export const departments = {
  EDITING: 'Editing',
  DESIGNING: 'Designing',
  TECH: 'Tech',
  CINEMATOGRAPHY: 'Cinematography',
  STUDIOS: 'Studios',
  PRODUCTION: 'Production',
  EDITORIAL: 'Editorial',
};

export const departmentChoices = { TECH: 'Tech', EDITORIAL: 'Editorial', PRODUCTION: 'Production' };

export const priorities = { URGENT: 'Urgent', HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' };
export const statuses = {
  NOT_STARTED: 'Not Started',
  IN_PROGRESS: 'In Progress',
  REVIEW: 'Review',
  REVISION: 'Revision',
  COMPLETED: 'Completed',
};
export const taskTypes = { EDITOR: 'Editor', DESIGNER: 'Designer', TECH: 'Tech', SHOOTS: 'Shoots', BOOKING: 'Booking' };
export const attachmentKinds = { REFERENCE: 'Reference file', FINAL: 'Final file' };
export const maxTaskAttachmentBytes = 4 * 1024 * 1024;

type Person = { id: string; name: string };
export type StaffAccount = Person & { email: string; role: 'ADMIN' | 'TEAM_MEMBER'; designation: string | null; department: keyof typeof departments | null; phone: string | null; joinedDate: string | null; avatarUrl: string | null };
export type StaffTask = {
  id: string;
  title: string;
  description: string;
  deadline: string | null;
  allottedAt: string | null;
  referenceUrl: string | null;
  driveUrl: string | null;
  department: keyof typeof departments | null;
  priority: keyof typeof priorities | null;
  status: keyof typeof statuses;
  type: keyof typeof taskTypes | null;
  assignee: Person | null;
  _count: { comments: number; attachments: number };
};
export type TaskAttachment = {
  id: string;
  fileName: string;
  size: number;
  kind: keyof typeof attachmentKinds;
};
export type TaskDetail = StaffTask & {
  comments: { id: string; author: Person | null; text: string; createdAt: string }[];
  attachments: TaskAttachment[];
};

export const taskDateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export function compareTaskDeadlines(a: StaffTask, b: StaffTask) {
  if (a.deadline && b.deadline) return a.deadline.localeCompare(b.deadline);
  return Number(b.deadline !== null) - Number(a.deadline !== null);
}
