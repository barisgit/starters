import {
  Button,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuTrigger,
} from "@__PROJECT__/ui";
import { CircleUser, LogOut } from "lucide-react";
import { useTranslation } from "react-i18next";

/** The signed-in viewer: their email beside Sign out, folded into a menu on phones. */
export function Account({
  email,
  onSignOut,
}: {
  email: string | null;
  onSignOut: () => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <div className="hidden min-w-0 items-center gap-1 sm:flex">
        {email !== null && (
          <span
            title={email}
            className="max-w-56 truncate px-2 text-ink-3 text-sm"
          >
            {email}
          </span>
        )}
        <Button variant="quiet" size="sm" onClick={onSignOut}>
          <LogOut aria-hidden="true" />
          {t("shell.signOut")}
        </Button>
      </div>
      <Menu modal={false}>
        <MenuTrigger
          render={
            <Button
              variant="quiet"
              size="sm"
              aria-label={t("shell.account")}
              className="pointer-coarse:min-w-11 sm:hidden [&_svg]:size-5"
            />
          }
        >
          <CircleUser aria-hidden="true" />
        </MenuTrigger>
        <MenuContent className="max-w-[calc(100vw-2rem)]">
          {email !== null && <MenuLabel>{email}</MenuLabel>}
          <MenuItem onClick={onSignOut}>
            <LogOut aria-hidden="true" />
            {t("shell.signOut")}
          </MenuItem>
        </MenuContent>
      </Menu>
    </>
  );
}
