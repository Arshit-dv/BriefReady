export interface SampleRequest {
  id: string;
  label: string;
  summary: string;
  text: string;
}

export const SAMPLE_REQUESTS: SampleRequest[] = [
  {
    id: "bakery",
    label: "Bakery website",
    summary: "Mixed deliverables, exclusion, tentative scope & vague term",
    text: "Hi! We need a modern website for our bakery with a home page, a menu page and a contact form. Maybe customers can order online later. We want it live before Diwali. No login needed. We'll send the photos.",
  },
  {
    id: "conflict",
    label: "Conflicting scope",
    summary: "Contradictory page count & subjective phrasing",
    text: "We want a simple, user-friendly website for our studio. Build five pages including an about page and a contact form. Actually, make it one page. Maybe add payment functionality later.",
  },
  {
    id: "auth",
    label: "Login & missing auth",
    summary: "Confirmed login feature with unspecified auth method",
    text: "Need a clean, fast web portal with a home page, dashboard and contact form where users can log in using an account. We'll send the logo.",
  },
];
