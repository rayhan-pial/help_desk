const title: string = "Server Downtime";

let priority = 1;

let isResolved = false

type TicketStatus = "open" | "in_progress" | "resolved" | "closed";

let currentStatus: TicketStatus = "in_progress";

interface Ticket {
  id: string;
  title: string;
  status: TicketStatus;
  description?: string;   // Optional property (like Optional[str] = None in Python)
  createdAt: Date;
}

const ticketOne: Ticket = {
  id: "TCK-101",
  title: "Database connection timeout",
  status: "open",
  description: "Production database is dropping connections intermittently.",
  createdAt: new Date()
};

function summarize(ticket: Ticket): string {
  return `[${ticket.status.toUpperCase()}] ${ticket.title}`;
}

const tickets: Ticket[] = [
  { id: "1", title: "API latency spike", status: "open", createdAt: new Date() },
  { id: "2", title: "Update README", status: "resolved", createdAt: new Date() },
  { id: "3", title: "UI styling broken", status: "in_progress", createdAt: new Date() },
  { id: "4", title: "Payment failure", status: "open", createdAt: new Date() },
  { id: "5", title: "Fix memory leak", status: "resolved", createdAt: new Date() }
];


const openTickets = tickets.filter(t => t.status === "open");

const openTicketTitles = openTickets.map(t => t.title);

const resolvedCount = tickets.filter(t => t.status === "resolved").length;

function findTicket(ticketsArray: Ticket[], id: string) {
  // Hover over 'findTicket' — TS infers return type as: Ticket | undefined
  return ticketsArray.find(t => t.id === id);
}

const result = findTicket(tickets, "3");

// console.log(result);
if (result !== undefined) {
  // Inside this block, TS knows 'result' is 100% a Ticket object
  console.log(result.title); 
}

function statusLabel(status: TicketStatus): string {
  switch (status) {
    case "open":
      return "Needs Attention";
    case "in_progress":
      return "Under Review";
    case "resolved":
      return "Fixed & Verified";
    case "closed":
      return "Archived";
    default:
      // This ensuring line catches you if you add a new TicketStatus later but forget to update the switch statement
      const _exhaustiveCheck: never = status;
      return _exhaustiveCheck;
  }
}
