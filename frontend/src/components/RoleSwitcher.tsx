import { ClipboardCheck, FlaskConical, Languages, Settings2 } from "lucide-react";
import { ROLE_COPY, ROLE_PROFILES, useExperience, type WorkstationRole } from "../experience";

const ROLE_ICONS = {
  supervisor: ClipboardCheck,
  engineer: Settings2,
  researcher: FlaskConical,
} as const;

export function RoleSwitcher() {
  const { role, locale, roleCopy, terms, setRole, setLocale } = useExperience();

  return (
    <div className="experience-controls">
      <div className="role-selector" data-testid="role-switcher" aria-label={terms.activeRole}>
        <div className="role-selector-heading">
          <span>{terms.activeRole}</span>
          <strong>{roleCopy.shortLabel}</strong>
        </div>
        <div className="role-selector-buttons">
          {(Object.keys(ROLE_PROFILES) as WorkstationRole[]).map((roleId) => {
            const Icon = ROLE_ICONS[roleId];
            const item = ROLE_PROFILES[roleId];
            const localized = locale === "id" ? ROLE_COPY.id[roleId] : ROLE_COPY.en[roleId];
            return (
              <button
                key={roleId}
                type="button"
                className={`role-btn ${role === roleId ? "active" : ""}`}
                aria-pressed={role === roleId}
                data-testid={`role-${roleId}`}
                title={localized.description}
                onClick={() => setRole(roleId)}
              >
                <Icon size={13} />
                <span>{localized.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="locale-selector" aria-label={terms.language}>
        <Languages size={13} />
        <button
          type="button"
          className={`locale-btn ${locale === "en" ? "active" : ""}`}
          data-testid="locale-en"
          aria-pressed={locale === "en"}
          onClick={() => setLocale("en")}
        >
          EN
        </button>
        <button
          type="button"
          className={`locale-btn ${locale === "id" ? "active" : ""}`}
          data-testid="locale-id"
          aria-pressed={locale === "id"}
          onClick={() => setLocale("id")}
        >
          ID
        </button>
      </div>
    </div>
  );
}
