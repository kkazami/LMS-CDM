/** Groups audit actions for filtering and reports. Pure module, safe for client components. */

export const CATEGORY_RULES: [RegExp, string][] = [
  [/LOGIN|LOGOUT|MFA|SESSION|LOCK|PIN|PASSWORD/, "Authentication & security"],
  [/^ACCOUNT_|^USER_|INVITATION|BULK_IMPORT|IMPORT/, "Accounts"],
  [/ROLE|PERMISSION/, "Roles & permissions"],
  [/BACKUP|RESTORE|DATABASE/, "Backup & database"],
  [/SETTING|TERM|POLICY|CONFIG/, "Configuration"],
  [/REPORT|EXPORT/, "Reports & exports"],
  [/COURSE|ENROLL|PROGRAM|FACULTY|ACADEMIC|ROSTER|SYLLABUS|GRADE|ATTENDANCE/, "Academic"],
];

export function auditCategory(action: string): string {
  for (const [re, label] of CATEGORY_RULES) if (re.test(action)) return label;
  return "Other";
}

export const AUDIT_CATEGORIES = [...CATEGORY_RULES.map(([, label]) => label), "Other"];
