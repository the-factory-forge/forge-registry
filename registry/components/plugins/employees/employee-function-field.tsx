import { NativeSelect } from "@/components/native-select";
import { employeeLabels, type EmployeeLabels } from "@/components/plugins/employees/labels";
import { employeeFunctionSchema } from "@/components/plugins/employees/schema";
import { inputClass } from "@/components/plugins/employees/styles";

const functionOptionLabels = {
  apprentice: "functionApprentice",
  junior: "functionJunior",
  senior: "functionSenior",
} as const;

export interface EmployeeFunctionFieldProps {
  id: string;
  value?: string | null;
  disabled?: boolean;
  labels: EmployeeLabels;
}

export function EmployeeFunctionField({ id, value, disabled, labels }: EmployeeFunctionFieldProps) {
  const selected = employeeFunctionSchema.safeParse(value);
  return (
    <div className="grid gap-2">
      <label htmlFor={id}>{labels.employeeFunction ?? employeeLabels.employeeFunction}</label>
      <NativeSelect
        id={id}
        name="employeeFunction"
        defaultValue={selected.success ? selected.data : ""}
        disabled={disabled}
        className={inputClass}
      >
        <option value="">{labels.functionUnassigned ?? employeeLabels.functionUnassigned}</option>
        {employeeFunctionSchema.options.map((value) => {
          const label = functionOptionLabels[value];
          return (
            <option key={value} value={value}>
              {labels[label] ?? employeeLabels[label]}
            </option>
          );
        })}
      </NativeSelect>
    </div>
  );
}
