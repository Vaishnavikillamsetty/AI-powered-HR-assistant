export interface Document {
  id: string;
  title: string;
  content: string;
  category: 'onboarding' | 'leave' | 'attendance' | 'benefits' | 'general';
}

export const KNOWLEDGE_BASE: Document[] = [
  {
    id: 'onboarding-1',
    title: 'V Cube Onboarding Process Overview',
    category: 'onboarding',
    content: `The V Cube onboarding process consists of 5 main steps:
1. Offer Acceptance: Sign and return your V Cube offer letter.
2. Document Submission: Provide ID, tax forms, and background check consent via the V Cube portal.
3. Account Setup: V Cube IT will set up your email, Slack, and internal tool access.
4. Orientation Session: A 2-hour session covering V Cube's culture and tools.
5. Team Introduction: Meeting your manager and immediate V Cube colleagues.`
  },
  {
    id: 'leave-1',
    title: 'V Cube Annual Leave Policy',
    category: 'leave',
    content: `V Cube employees are entitled to 20 days of paid annual leave per calendar year. 
Leave must be requested at least 2 weeks in advance through the V Cube HR portal. 
Unused leave up to 5 days can be carried over to the next year.`
  },
  {
    id: 'leave-2',
    title: 'V Cube Sick and Personal Leave',
    category: 'leave',
    content: `V Cube employees receive 10 days of paid sick leave and 5 days of personal leave annually. 
For sick leave exceeding 3 consecutive days, a medical certificate is required. 
Personal leave can be used for family emergencies or urgent private matters.`
  },
  {
    id: 'attendance-1',
    title: 'V Cube Working Hours and Attendance',
    category: 'attendance',
    content: `Standard working hours at V Cube are 9:00 AM to 6:00 PM, Monday through Friday. 
We offer a 30-minute grace period for arrival (up to 9:30 AM). 
Lunch break is 1 hour, typically taken between 12:00 PM and 2:00 PM.`
  },
  {
    id: 'benefits-1',
    title: 'V Cube Health and Wellness Benefits',
    category: 'benefits',
    content: `All full-time V Cube employees are enrolled in our Premium Health Insurance plan from day one. 
We also provide a $50 monthly reimbursement for gym memberships or wellness apps. 
Mental health support is available through V Cube's Employee Assistance Program (EAP).`
  },
  {
    id: 'benefits-2',
    title: 'V Cube Office Perks',
    category: 'benefits',
    content: `The V Cube office provides free snacks and coffee daily. 
Every Friday, we have a catered 'Team Lunch' where the whole V Cube team eats together. 
Commuter benefits include a pre-tax transit pass program.`
  },
  {
    id: 'general-1',
    title: 'Contacting V Cube HR',
    category: 'general',
    content: `For any specific requests, payroll issues, or policy exceptions, please contact the V Cube HR team at hr-support@vcube.com or visit the HR desk on the 4th floor.`
  }
];

const COMMON_WORDS = new Set(["what", "when", "where", "which", "does", "have", "about", "explain", "describe", "tell", "please", "clearly", "cube", "company", "policy", "policies", "employee", "employees", "with", "from", "that", "this", "there", "many", "much", "your", "the", "are", "for", "can", "how", "and", "get", "our", "you", "step", "will", "should"]);
/** Everyday words people use for things the policies call something else. */
const SAME_MEANING: Record<string, string> = {
  holiday: "leave", holidays: "leave", vacation: "leave", ill: "sick", medical: "health", insurance: "health", doctor: "health",
  timing: "hours", timings: "hours", late: "grace", time: "hours", joining: "onboarding", join: "onboarding", induction: "onboarding",
  food: "lunch", perks: "perks", rules: "attendance", email: "contact", phone: "contact", problem: "contact"
};
const stem = (word: string) => word.replace(/(ies|es|s)$/, (end) => (end === "ies" ? "y" : ""));

/** Returns the policies that best match a question, most relevant first. */
export function findPolicies(query: string, limit = 2): Document[] {
  const words = [...new Set((query.toLowerCase().match(/[a-z]+/g) ?? [])
    .filter((word) => word.length > 2 && !COMMON_WORDS.has(word))
    .map((word) => stem(SAME_MEANING[word] ?? word)))];
  const scored = KNOWLEDGE_BASE.map((doc) => {
    const title = `${doc.title} ${doc.category}`.toLowerCase(), content = doc.content.toLowerCase();
    const score = words.reduce((sum, word) => sum + (title.includes(word) ? 3 : 0) + (content.includes(word) ? 1 : 0), 0);
    return { doc, score };
  }).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score);
  return scored.filter(({ score }) => score >= scored[0].score / 2).slice(0, limit).map(({ doc }) => doc);
}
