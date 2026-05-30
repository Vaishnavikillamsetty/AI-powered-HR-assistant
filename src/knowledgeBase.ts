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

export function retrieveContext(query: string): string {
  const lowercaseQuery = query.toLowerCase();
  const queryWords = lowercaseQuery.split(/\s+/).filter(word => word.length > 3);
  
  const relevantDocs = KNOWLEDGE_BASE.filter(doc => {
    const title = doc.title.toLowerCase();
    const content = doc.content.toLowerCase();
    const category = doc.category.toLowerCase();
    
    // Check for direct match first
    if (title.includes(lowercaseQuery) || content.includes(lowercaseQuery) || category.includes(lowercaseQuery)) {
      return true;
    }
    
    // Check for word matches
    return queryWords.some(word => title.includes(word) || content.includes(word) || category.includes(word));
  });

  if (relevantDocs.length === 0) return "";

  // Sort by relevance (number of word matches)
  const sortedDocs = relevantDocs.sort((a, b) => {
    const aMatches = queryWords.filter(word => a.title.toLowerCase().includes(word) || a.content.toLowerCase().includes(word)).length;
    const bMatches = queryWords.filter(word => b.title.toLowerCase().includes(word) || b.content.toLowerCase().includes(word)).length;
    return bMatches - aMatches;
  });

  return sortedDocs.slice(0, 3).map(doc => `[Source: ${doc.title}]\n${doc.content}`).join('\n\n');
}
