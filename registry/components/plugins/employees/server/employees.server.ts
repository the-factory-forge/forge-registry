import {
  createEmployeeSchema,
  employeeIdSchema,
  EMPLOYEE_PAGE_SIZE,
  employeeDefaultSort,
  type EmployeeStatus,
  isEmployeeAdmin,
  sortEmployees,
  type EmployeeSort,
  employeeDirectoryQuery,
  setEmployeeBanSchema,
  updateEmployeeSchema,
  type Employee,
  type CreateEmployee,
  type UpdateEmployee,
  type VerificationResult,
} from "@/components/plugins/employees/schema";

/** Structural subset of Better Auth's admin API; the host owns its auth instance. */
export interface EmployeesAuthApi {
  listUsers(input: {
    headers: Headers;
    query: { limit: number; offset: number; sortBy: string; sortDirection: "asc" | "desc" };
  }): Promise<{ users: Employee[]; total: number }>;
  createUser(input: {
    headers: Headers;
    body: Omit<CreateEmployee, "employeeFunction"> & {
      data: { mustChangePassword: boolean; employeeFunction?: CreateEmployee["employeeFunction"] };
    };
  }): Promise<{ user: Employee }>;
  getUser(input: { headers: Headers; query: { id: string } }): Promise<Employee>;
  adminUpdateUser(input: {
    headers: Headers;
    body: {
      userId: string;
      data: {
        name: string;
        email: string;
        role: string;
        emailVerified?: boolean;
        employeeFunction?: UpdateEmployee["employeeFunction"];
      };
    };
  }): Promise<Employee>;
  banUser(input: { headers: Headers; body: { userId: string } }): Promise<{ user: Employee }>;
  unbanUser(input: { headers: Headers; body: { userId: string } }): Promise<{ user: Employee }>;
  removeUser(input: { headers: Headers; body: { userId: string } }): Promise<unknown>;
  sendVerificationEmail(input: { body: { email: string; callbackURL: string } }): Promise<unknown>;
}
export interface EmployeeActor {
  id: string;
  role?: string | null;
  banned?: boolean | null;
  mustChangePassword?: boolean | null;
}
export interface EmployeeServiceOptions {
  api: EmployeesAuthApi;
  headers: Headers;
  /** A freshly authenticated server session, never client input. Create per request. */
  actor: EmployeeActor | null;
  verificationEnabled: boolean;
  /** Issue an expiring single-use link and await delivery; reject when sending fails. */
  sendInvitation: (employee: Employee, invitationURL: string) => Promise<void>;
  /** Replace provider deletion with the host's atomic retention/account transaction. */
  removeEmployee?: (id: string, decision: unknown) => Promise<void>;
  /** Required when Customers is installed: exclude profiles before pagination and mutations. */
  directory?: {
    list(offset: number, limit: number): Promise<{ users: Employee[]; total: number }>;
    /** Optional native ordering for large directories, applied before the offset. */
    listSorted?(
      offset: number,
      limit: number,
      sort: EmployeeSort,
    ): Promise<{ users: Employee[]; total: number }>;
    contains(id: string): Promise<boolean>;
  };
}

export function createEmployeeService({
  api,
  headers,
  actor,
  verificationEnabled,
  sendInvitation,
  removeEmployee,
  directory,
}: EmployeeServiceOptions) {
  if (!actor || actor.banned || actor.mustChangePassword || !isEmployeeAdmin(actor.role)) {
    throw new Error("Administrator access required.");
  }
  const actorId = actor.id;
  async function requireEmployee(id = actorId) {
    if (directory && (!(await directory.contains(actorId)) || !(await directory.contains(id))))
      throw new Error("Employee access required.");
  }
  async function getEmployee(id: string) {
    await requireEmployee(id);
    return api.getUser({ headers, query: { id } });
  }
  async function listEmployees(offset: number, sort?: EmployeeSort, status?: EmployeeStatus) {
    await requireEmployee();
    const list = (start: number, limit: number) =>
      directory
        ? directory.list(start, limit)
        : api.listUsers({
            headers,
            query: { limit, offset: start, sortBy: "name", sortDirection: "asc" },
          });
    if (!status && !sort) return list(offset, EMPLOYEE_PAGE_SIZE);
    if (!status && sort && directory?.listSorted)
      return directory.listSorted(offset, EMPLOYEE_PAGE_SIZE, sort);
    if (!status && !directory && (sort?.field === "name" || sort?.field === "email"))
      return api.listUsers({
        headers,
        query: {
          limit: EMPLOYEE_PAGE_SIZE,
          offset,
          sortBy: sort.field,
          sortDirection: sort.direction,
        },
      });
    // Filtering and host-computed columns use the full authorized directory.
    const rows: Employee[] = [];
    let batch;
    do {
      batch = await list(rows.length, EMPLOYEE_PAGE_SIZE);
      rows.push(...batch.users);
    } while (batch.users.length && rows.length < batch.total);
    const matching = status
      ? rows.filter((row) => Boolean(row.banned) === (status === "disabled"))
      : rows;
    return {
      users: sortEmployees(matching, sort ?? employeeDefaultSort).slice(
        offset,
        offset + EMPLOYEE_PAGE_SIZE,
      ),
      total: matching.length,
    };
  }
  return {
    get(input: unknown) {
      return getEmployee(employeeIdSchema.parse(input).id);
    },
    list(input: unknown) {
      const { offset, sort, status } = employeeDirectoryQuery.parse(input);
      return listEmployees(offset, sort, status);
    },
    async create(input: unknown, invitationURL: string) {
      const { employeeFunction, ...data } = createEmployeeSchema.parse(input);
      await requireEmployee();
      if (!verificationEnabled) throw new Error("Email delivery is not configured.");
      const { user } = await api.createUser({
        headers,
        body: {
          ...data,
          data: {
            mustChangePassword: true,
            ...(employeeFunction !== undefined ? { employeeFunction } : {}),
          },
        },
      });
      try {
        await sendInvitation(user, invitationURL);
        return { user, invitationSent: true };
      } catch {
        // Keep the created account visible so an administrator can retry delivery.
        return { user, invitationSent: false };
      }
    },
    async setBan(input: unknown) {
      const { id, banned } = setEmployeeBanSchema.parse(input);
      await requireEmployee(id);
      const request = { headers, body: { userId: id } };
      const { user } = banned ? await api.banUser(request) : await api.unbanUser(request);
      return user;
    },
    async update(input: unknown) {
      const data: UpdateEmployee = updateEmployeeSchema.parse(input);
      await requireEmployee(data.id);
      if (data.id === actorId && data.role !== "admin")
        throw new Error("You cannot remove your own administrator access.");
      const employee = await api.getUser({ headers, query: { id: data.id } });
      const email = data.email.toLowerCase();
      return api.adminUpdateUser({
        headers,
        body: {
          userId: data.id,
          data: {
            name: data.name,
            email,
            role: data.role,
            ...(data.employeeFunction !== undefined
              ? { employeeFunction: data.employeeFunction }
              : {}),
            ...(email !== employee.email.toLowerCase() ? { emailVerified: false } : {}),
          },
        },
      });
    },
    async remove(input: unknown, decision?: unknown) {
      const { id } = employeeIdSchema.parse(input);
      await requireEmployee(id);
      if (id === actorId) throw new Error("You cannot delete your own account.");
      if (removeEmployee) await removeEmployee(id, decision);
      else await api.removeUser({ headers, body: { userId: id } });
      return { success: true };
    },
    /** callbackURL must be constructed by the host from its configured origin and validated locale. */
    async sendVerification(
      input: unknown,
      callbackURL: string,
      invitationURL: string,
    ): Promise<VerificationResult> {
      const { id } = employeeIdSchema.parse(input);
      const employee = await getEmployee(id);
      if (employee.banned) throw new Error("This account is disabled.");
      if (!employee.mustChangePassword && employee.emailVerified) return { status: "verified" };
      if (!verificationEnabled) return { status: "unavailable" };
      // Authorize the recipient above; forwarding admin cookies would target the admin instead.
      if (employee.mustChangePassword) {
        await sendInvitation(employee, invitationURL);
      } else {
        await api.sendVerificationEmail({ body: { email: employee.email, callbackURL } });
      }
      return { status: "sent" };
    },
  };
}
