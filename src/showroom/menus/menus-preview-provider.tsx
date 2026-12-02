"use client";

import { useLocation } from "@tanstack/react-router";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { createMenusAgentOperation } from "@/components/connectors/agents-menus/server";
import { DirectoryStateControl } from "@/showroom/directory-state-control";
import { PluginWebMcp } from "@/showroom/plugin-webmcp";
import { PreviewNavigationSections } from "@/showroom/preview-controls";
import { PreviewLanguageSwitcher } from "@/showroom/preview-language-switcher";
import { ShowroomLink as Link, useShowroomParams } from "@/showroom/routing";
import { ShowroomPreview } from "@/showroom/showroom-preview";

import { createMenusMock } from "./menus-mock";

const Context = createContext<{
  mock: ReturnType<typeof createMenusMock>;
  legacy: ReturnType<typeof createMenusMock>;
  workspace: ReturnType<typeof createMenusMock>;
} | null>(null);
export function useMenusMock(mode: "mock" | "legacy" | "workspace" = "mock") {
  const mock = useContext(Context)?.[mode];
  if (!mock) throw new Error("Missing menus preview provider");
  useSyncExternalStore(mock.subscribe, mock.snapshot, () => 0);
  return mock;
}

export function MenusPreviewProvider({ children }: { children: ReactNode }) {
  const path = useLocation({ select: (location) => location.pathname });
  const [legacy] = useState(() => createMenusMock());
  const [workspace] = useState(() => createMenusMock(true));
  useEffect(
    () => () => {
      legacy.drive.dispose();
      workspace.drive.dispose();
    },
    [legacy, workspace],
  );
  const { locale, segments } = useShowroomParams();
  const current = segments[0];
  const mock =
    !current ||
    current === "menu" ||
    current === "create-menu" ||
    current === "labels" ||
    current === "unassigned"
      ? workspace
      : legacy;
  useSyncExternalStore(mock.subscribe, mock.snapshot, () => 0);
  return (
    <Context.Provider value={{ mock, legacy, workspace }}>
      {path.includes("/admin/menus") && (
        <PluginWebMcp
          operations={[
            createMenusAgentOperation<undefined>({
              client: () => mock.client,
              cards: mock === workspace ? () => mock.client : undefined,
              authorize: async () => true,
            }),
          ]}
          revision={mock === workspace ? "workspace" : "legacy"}
          context={{
            plugin: "menus",
            menuId: segments[0] === "menu" ? segments[1] : undefined,
            recordId: segments[0] === "menu" ? segments[2] : segments[0],
          }}
        />
      )}
      <ShowroomPreview
        navigation={
          <PreviewNavigationSections
            publicLinks={
              <>
                <Link href={`/${locale}/menus`}>Menu page</Link>
                <Link href={`/${locale}/menus/showcase`}>Cards</Link>
              </>
            }
            adminLinks={
              <>
                <Link href={`/${locale}/admin/menus`}>Menu cards</Link>
                {mock === workspace && workspace.cards.length > 0 && (
                  <ul className="border-l border-border pl-3">
                    {workspace.cards.map((menu) => (
                      <li key={menu.id}>
                        <Link
                          href={`/${locale}/admin/menus/menu/${menu.id}`}
                          onClick={(event) => {
                            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
                              return;
                            const href = `/${locale}/admin/menus/menu/${menu.id}`;
                            if (window.location.pathname.replace(/\/$/, "") !== href) return;
                            const target = document.getElementById(`factory-menu-${menu.id}`);
                            if (target) {
                              event.preventDefault();
                              target.scrollIntoView({ block: "start" });
                            }
                          }}
                        >
                          {menu.translations.en?.name ?? Object.values(menu.translations)[0]?.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                <Link href={`/${locale}/admin/menus/items`}>Item table</Link>
              </>
            }
          />
        }
        controls={
          <>
            <PreviewLanguageSwitcher />
            {(current === "items" || mock.items.some(({ id }) => id === segments.at(-1))) && (
              <DirectoryStateControl
                value={mock.listState}
                onChange={(value) => mock.setListState(value)}
                includeEmpty
              />
            )}
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={mock.fail}
                onChange={(event) => mock.setFail(event.target.checked)}
              />
              Simulate action failures
            </label>
          </>
        }
      >
        {children}
      </ShowroomPreview>
    </Context.Provider>
  );
}
