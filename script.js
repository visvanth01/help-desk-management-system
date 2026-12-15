const STORAGE_KEY = "helpdesk_tickets_v2";
const CURRENT_AGENT = "Visvanth Sukumar";

let tickets = loadTickets();
let activeView = "overview";
let overviewStatus = "All";
let selectedTicketId = null;
let toastTimer;

function loadTickets() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    const parsed = stored ? JSON.parse(stored) : [];
    if (!Array.isArray(parsed)) return [];

    // Existing tickets without history remain without invented events.
    return parsed.map(ticket => ({
      ...ticket,
      activity: Array.isArray(ticket.activity) ? ticket.activity : []
    }));
  } catch {
    return [];
  }
}

function saveTickets() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tickets));
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

function initials(name = "") {
  return name.split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0])
    .join("")
    .toUpperCase() || "NA";
}

function formatDate(timestamp) {
  const date = new Date(timestamp);
  return date.toLocaleDateString("en", {
    day: "numeric",
    month: "short"
  });
}

function timeAgo(timestamp) {
  const mins = Math.max(
    1,
    Math.floor((Date.now() - timestamp) / 60000)
  );

  if (mins < 60) return `${mins}m ago`;

  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

/* ACTIVITY TIMELINE FUNCTIONS */

function createActivity(action, details, timestamp = Date.now()) {
  return {
    id: `${timestamp}-${Math.random().toString(36).slice(2, 8)}`,
    action,
    details,
    actor: CURRENT_AGENT,
    timestamp
  };
}

function formatActivityDate(timestamp) {
  return new Date(timestamp).toLocaleString([], {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

function renderActivityTimeline(ticket) {
  const container = document.getElementById("activityTimeline");

  const activities = [...(ticket.activity || [])]
    .sort((a, b) => b.timestamp - a.timestamp);

  if (!activities.length) {
    container.innerHTML = `
      <div class="activity-empty">
        No previous activity was recorded for this ticket.
        New updates will appear here.
      </div>
    `;
    return;
  }

  container.innerHTML = activities.map(item => `
    <article class="activity-item">
      <span class="activity-marker" aria-hidden="true"></span>

      <div class="activity-content">
        <div class="activity-heading">
          <strong>${escapeHTML(item.action)}</strong>
          <time datetime="${new Date(item.timestamp).toISOString()}">
            ${escapeHTML(formatActivityDate(item.timestamp))}
          </time>
        </div>

        <p>${escapeHTML(item.details)}</p>

        <span class="activity-actor">
          By ${escapeHTML(item.actor || "Support team")}
        </span>
      </div>
    </article>
  `).join("");
}

/* GENERAL UI FUNCTIONS */

function statusClass(status) {
  return status === "Open"
    ? "status-open"
    : status === "In Progress"
      ? "status-progress"
      : "status-resolved";
}

function priorityClass(priority) {
  return `priority-${priority.toLowerCase()}`;
}

function statusPill(status) {
  return `
    <span class="status-pill ${statusClass(status)}">
      ${escapeHTML(status)}
    </span>
  `;
}

function priorityPill(priority) {
  return `
    <span class="priority-pill ${priorityClass(priority)}">
      ${escapeHTML(priority)}
    </span>
  `;
}

function showToast(message) {
  const toast = document.getElementById("toast");

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2600);
}

function getCounts() {
  return {
    total: tickets.length,
    open: tickets.filter(t => t.status === "Open").length,
    progress: tickets.filter(t => t.status === "In Progress").length,
    resolved: tickets.filter(t => t.status === "Resolved").length
  };
}

function renderStats() {
  const c = getCounts();

  document.getElementById("totalStat").textContent = c.total;
  document.getElementById("openStat").textContent = c.open;
  document.getElementById("progressStat").textContent = c.progress;
  document.getElementById("resolvedStat").textContent = c.resolved;
  document.getElementById("navTicketCount").textContent = c.total;
}

function renderTicketRows(list, targetId, compact = false) {
  const target = document.getElementById(targetId);

  if (!list.length) {
    target.innerHTML = "";
    return;
  }

  target.innerHTML = list.map(ticket => compact ? `
    <tr>
      <td>
        <span class="ticket-id">${escapeHTML(ticket.id)}</span>
        <span class="ticket-title">${escapeHTML(ticket.title)}</span>
      </td>

      <td>
        <div class="requester-cell">
          <span class="mini-avatar">${escapeHTML(initials(ticket.requester))}</span>
          ${escapeHTML(ticket.requester)}
        </div>
      </td>

      <td>${priorityPill(ticket.priority)}</td>
      <td>${statusPill(ticket.status)}</td>
      <td>${timeAgo(ticket.updatedAt)}</td>

      <td>
        <button class="row-action" data-action="details"
          data-id="${ticket.id}" aria-label="View ticket">•••</button>
      </td>
    </tr>
  ` : `
    <tr>
      <td>
        <span class="ticket-id">${escapeHTML(ticket.id)}</span>
        <span class="ticket-title">${escapeHTML(ticket.title)}</span>
      </td>

      <td>
        <div class="requester-cell">
          <span class="mini-avatar">${escapeHTML(initials(ticket.requester))}</span>
          ${escapeHTML(ticket.requester)}
        </div>
      </td>

      <td>${escapeHTML(ticket.category)}</td>
      <td>${priorityPill(ticket.priority)}</td>
      <td>${statusPill(ticket.status)}</td>
      <td>${timeAgo(ticket.updatedAt)}</td>

      <td>
        <button class="row-action" data-action="details"
          data-id="${ticket.id}" aria-label="View ticket">View ↗</button>
      </td>
    </tr>
  `).join("");
}

function renderPriority() {
  const counts = ["High", "Medium", "Low"].map(priority => ({
    priority,
    count: tickets.filter(
      t => t.priority === priority && t.status !== "Resolved"
    ).length
  }));

  const max = Math.max(1, ...counts.map(c => c.count));

  document.getElementById("priorityList").innerHTML = counts.map(c => `
    <div class="priority-row">
      <span>${c.priority}</span>
      <div class="priority-track">
        <div class="priority-fill fill-${c.priority.toLowerCase()}"
          style="width:${c.count / max * 100}%"></div>
      </div>
      <strong>${c.count}</strong>
    </div>
  `).join("");
}

function renderOverview() {
  const filtered = tickets
    .filter(t => overviewStatus === "All" || t.status === overviewStatus)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 6);

  renderTicketRows(filtered, "overviewTableBody", true);

  document.getElementById("overviewEmpty")
    .classList.toggle("hidden", filtered.length > 0);
}

function getFilteredTickets() {
  const query = (
    document.getElementById("ticketSearch").value || ""
  ).toLowerCase().trim();

  const status = document.getElementById("statusFilter").value;
  const priority = document.getElementById("priorityFilter").value;

  return tickets.filter(t => {
    const matchesQuery = !query ||
      [t.id, t.title, t.requester, t.email, t.category]
        .some(v => String(v).toLowerCase().includes(query));

    return matchesQuery &&
      (status === "All" || t.status === status) &&
      (priority === "All" || t.priority === priority);
  }).sort((a, b) => b.updatedAt - a.updatedAt);
}

function renderAllTickets() {
  const filtered = getFilteredTickets();

  renderTicketRows(filtered, "allTicketsBody", false);

  document.getElementById("ticketsEmpty")
    .classList.toggle("hidden", filtered.length > 0);

  document.getElementById("ticketCountLabel").textContent =
    `Showing ${filtered.length} of ${tickets.length} tickets`;
}

function renderReports() {
  const c = getCounts();

  const rate = c.total
    ? Math.round(c.resolved / c.total * 100)
    : 0;

  document.getElementById("resolutionRate").textContent = `${rate}%`;
  document.getElementById("resolutionBar").style.width = `${rate}%`;

  document.getElementById("highPriorityCount").textContent =
    tickets.filter(t => t.priority === "High").length;

  document.getElementById("activeWorkload").textContent =
    c.open + c.progress;

  const statusItems = [
    ["Open", c.open, "#e9a23b"],
    ["In Progress", c.progress, "#5689e7"],
    ["Resolved", c.resolved, "#42ad81"]
  ];

  const priorityItems = ["High", "Medium", "Low"].map(p => [
    p,
    tickets.filter(t => t.priority === p).length,
    p === "High" ? "#e88a82" : p === "Medium" ? "#f1bd69" : "#71b89a"
  ]);

  const makeRows = items => items.map(([label, count, color]) => `
    <div class="breakdown-row">
      <span>${label}</span>
      <div class="priority-track">
        <div class="priority-fill"
          style="width:${tickets.length ? count / tickets.length * 100 : 0}%;background:${color}">
        </div>
      </div>
      <strong>${count}</strong>
    </div>
  `).join("");

  document.getElementById("statusBreakdown").innerHTML =
    makeRows(statusItems);

  document.getElementById("priorityBreakdown").innerHTML =
    makeRows(priorityItems);
}

function render() {
  renderStats();
  renderOverview();
  renderAllTickets();
  renderPriority();
  renderReports();
}

function setView(view) {
  activeView = view;

  const overview = view === "overview";

  document.getElementById("overviewPanels")
    .classList.toggle("hidden", !overview);

  document.getElementById("ticketsView")
    .classList.toggle("hidden", view !== "tickets");

  document.getElementById("reportsView")
    .classList.toggle("hidden", view !== "reports");

  document.getElementById("breadcrumbCurrent").textContent =
    view.charAt(0).toUpperCase() + view.slice(1);

  document.getElementById("pageTitle").innerHTML =
    view === "overview"
      ? 'Good morning, Visvanth <span class="wave">✦</span>'
      : view === "tickets"
        ? "All tickets"
        : "Support reports";

  document.getElementById("pageSubtitle").textContent =
    view === "overview"
      ? "Here’s what’s happening with your support queue today."
      : view === "tickets"
        ? "Review and manage every support request."
        : "Understand your team's support activity at a glance.";

  document.querySelectorAll(".nav-link").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.view === view);
  });

  render();
}

/* CREATE AND EDIT TICKET */

function openCreateModal(ticket = null) {
  document.getElementById("ticketForm").reset();

  document.getElementById("editingId").value = ticket?.id || "";

  document.getElementById("modalTitle").textContent =
    ticket ? "Edit ticket details" : "Create a new ticket";

  document.getElementById("saveTicketBtn").innerHTML =
    ticket ? "Save changes <span>→</span>" : "Create ticket <span>→</span>";

  if (ticket) {
    document.getElementById("ticketTitle").value = ticket.title;
    document.getElementById("requesterName").value = ticket.requester;
    document.getElementById("requesterEmail").value = ticket.email;
    document.getElementById("ticketCategory").value = ticket.category;
    document.getElementById("ticketPriority").value = ticket.priority;

    const assigneeSelect = document.getElementById("ticketAssignee");

    if (
      ticket.assignee &&
      ![...assigneeSelect.options].some(
        option => option.value === ticket.assignee
      )
    ) {
      const option = document.createElement("option");
      option.value = ticket.assignee;
      option.textContent = ticket.assignee;
      assigneeSelect.appendChild(option);
    }

    assigneeSelect.value = ticket.assignee || "Unassigned";

    document.getElementById("ticketStatus").value = ticket.status;
    document.getElementById("ticketDescription").value = ticket.description;
  } else {
    document.getElementById("ticketStatus").value = "Open";
  }

  document.getElementById("ticketModal").classList.remove("hidden");
  document.getElementById("ticketTitle").focus();
}

function closeCreateModal() {
  document.getElementById("ticketModal").classList.add("hidden");
}

/* TICKET DETAILS */

function openDetails(id) {
  const ticket = tickets.find(t => t.id === id);
  if (!ticket) return;

  selectedTicketId = id;

  document.getElementById("detailId").textContent =
    `${ticket.id} · ${ticket.category.toUpperCase()}`;

  document.getElementById("detailTitle").textContent = ticket.title;

  document.getElementById("detailMeta").textContent =
    `Created ${formatDate(ticket.createdAt)} by ${ticket.requester}`;

  document.getElementById("detailDescription").textContent =
    ticket.description;

  document.getElementById("detailFacts").innerHTML = `
    <div class="fact">
      <span>REQUESTER</span>
      <strong>${escapeHTML(ticket.requester)}</strong>
    </div>

    <div class="fact">
      <span>EMAIL</span>
      <strong>${escapeHTML(ticket.email)}</strong>
    </div>

    <div class="fact">
      <span>PRIORITY</span>
      <strong>${escapeHTML(ticket.priority)}</strong>
    </div>

    <div class="fact">
      <span>STATUS</span>
      <strong>${escapeHTML(ticket.status)}</strong>
    </div>

    <div class="fact">
      <span>ASSIGNED TO</span>
      <strong>${escapeHTML(ticket.assignee || "Unassigned")}</strong>
    </div>

    <div class="fact">
      <span>LAST UPDATED</span>
      <strong>${timeAgo(ticket.updatedAt)}</strong>
    </div>
  `;

  renderActivityTimeline(ticket);

  document.getElementById("resolveTicketBtn").textContent =
    ticket.status === "Resolved"
      ? "Reopen ticket ↗"
      : "Mark resolved ✓";

  document.getElementById("detailModal").classList.remove("hidden");
}

function closeDetails() {
  document.getElementById("detailModal").classList.add("hidden");
}

function generateId() {
  const highest = tickets.reduce(
    (max, t) => Math.max(max, Number(t.id.split("-")[1]) || 1000),
    1000
  );

  return `HD-${highest + 1}`;
}

/* SAVE TICKET AND RECORD ACTIVITY */

function saveTicket(event) {
  event.preventDefault();

  const editingId = document.getElementById("editingId").value;
  const existing = tickets.find(t => t.id === editingId);
  const now = Date.now();

  const ticket = {
    id: editingId || generateId(),
    title: document.getElementById("ticketTitle").value.trim(),
    requester: document.getElementById("requesterName").value.trim(),
    email: document.getElementById("requesterEmail").value.trim(),
    category: document.getElementById("ticketCategory").value,
    priority: document.getElementById("ticketPriority").value,
    assignee: document.getElementById("ticketAssignee").value,
    status: document.getElementById("ticketStatus").value,
    description: document.getElementById("ticketDescription").value.trim(),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    activity: existing ? [...(existing.activity || [])] : []
  };

  if (existing) {
    const labels = {
      title: "Ticket title",
      requester: "Requester",
      email: "Requester email",
      category: "Category",
      priority: "Priority",
      assignee: "Assignee",
      status: "Status",
      description: "Description"
    };

    Object.keys(labels).forEach(field => {
      if (existing[field] !== ticket[field]) {
        const before = existing[field] ||
          (field === "assignee" ? "Unassigned" : "Empty");

        const after = ticket[field] ||
          (field === "assignee" ? "Unassigned" : "Empty");

        ticket.activity.push(
          createActivity(
            `${labels[field]} changed`,
            `${before} → ${after}`,
            now
          )
        );
      }
    });

    tickets = tickets.map(t =>
      t.id === editingId ? ticket : t
    );

  } else {
    ticket.activity.push(
      createActivity(
        "Ticket created",
        `Ticket ${ticket.id} was created.`,
        now
      )
    );

    tickets.unshift(ticket);
  }

  saveTickets();
  closeCreateModal();
  render();

  showToast(
    existing
      ? "Ticket updated successfully."
      : `Ticket ${ticket.id} created.`
  );
}

/* DELETE TICKET */

function deleteSelectedTicket() {
  if (!selectedTicketId) return;

  if (!confirm("Delete this ticket? This action cannot be undone.")) {
    return;
  }

  tickets = tickets.filter(t => t.id !== selectedTicketId);

  saveTickets();
  closeDetails();
  render();

  showToast("Ticket deleted.");
}

/* CHANGE STATUS AND RECORD ACTIVITY */

function toggleResolved() {
  const ticket = tickets.find(t => t.id === selectedTicketId);
  if (!ticket) return;

  const previousStatus = ticket.status;

  ticket.status =
    ticket.status === "Resolved"
      ? "Open"
      : "Resolved";

  ticket.updatedAt = Date.now();

  if (!Array.isArray(ticket.activity)) {
    ticket.activity = [];
  }

  ticket.activity.push(
    createActivity(
      "Status changed",
      `${previousStatus} → ${ticket.status}`,
      ticket.updatedAt
    )
  );

  saveTickets();
  closeDetails();
  render();

  showToast(
    ticket.status === "Resolved"
      ? "Ticket marked as resolved."
      : "Ticket reopened."
  );
}

/* EVENT LISTENERS */

function bindEvents() {
  document.querySelectorAll(".nav-link").forEach(btn => {
    btn.addEventListener("click", () => setView(btn.dataset.view));
  });

  document.getElementById("newTicketBtn")
    .addEventListener("click", () => openCreateModal());

  document.getElementById("newTicketBtn2")
    .addEventListener("click", () => openCreateModal());

  document.getElementById("quickCreate")
    .addEventListener("click", () => openCreateModal());

  document.getElementById("viewAllBtn")
    .addEventListener("click", () => setView("tickets"));

  document.getElementById("quickView")
    .addEventListener("click", () => setView("tickets"));

  document.getElementById("quickReports")
    .addEventListener("click", () => setView("reports"));

  document.getElementById("closeModal")
    .addEventListener("click", closeCreateModal);

  document.getElementById("cancelModal")
    .addEventListener("click", closeCreateModal);

  document.getElementById("ticketForm")
    .addEventListener("submit", saveTicket);

  document.getElementById("closeDetail")
    .addEventListener("click", closeDetails);

  document.getElementById("deleteTicketBtn")
    .addEventListener("click", deleteSelectedTicket);

  document.getElementById("resolveTicketBtn")
    .addEventListener("click", toggleResolved);

  document.getElementById("editTicketBtn")
    .addEventListener("click", () => {
      const ticket = tickets.find(t => t.id === selectedTicketId);

      if (ticket) {
        closeDetails();
        openCreateModal(ticket);
      }
    });

  document.getElementById("ticketSearch")
    .addEventListener("input", renderAllTickets);

  document.getElementById("statusFilter")
    .addEventListener("change", renderAllTickets);

  document.getElementById("priorityFilter")
    .addEventListener("change", renderAllTickets);

  document.getElementById("resetFilters")
    .addEventListener("click", () => {
      document.getElementById("ticketSearch").value = "";
      document.getElementById("statusFilter").value = "All";
      document.getElementById("priorityFilter").value = "All";

      renderAllTickets();
    });

  document.getElementById("overviewTabs")
    .addEventListener("click", event => {
      const btn = event.target.closest("[data-status]");
      if (!btn) return;

      overviewStatus = btn.dataset.status;

      document.querySelectorAll(".filter-tab").forEach(tab => {
        tab.classList.toggle("active", tab === btn);
      });

      renderOverview();
    });

  document.body.addEventListener("click", event => {
    const action = event.target.closest("[data-action='details']");

    if (action) {
      openDetails(action.dataset.id);
    }
  });

  document.getElementById("globalSearch")
    .addEventListener("input", event => {
      document.getElementById("ticketSearch").value = event.target.value;

      setView("tickets");
      renderAllTickets();
    });

  document.getElementById("mobileMenu")
    .addEventListener("click", () => {
      document.getElementById("sidebar").classList.toggle("open");
    });

  document.getElementById("helpCentreBtn")
    .addEventListener("click", () => {
      showToast("Help centre content can be connected here.");
    });

  document.getElementById("notificationBtn")
    .addEventListener("click", () => {
      showToast("You're all caught up on notifications.");
    });

  [
    document.getElementById("ticketModal"),
    document.getElementById("detailModal")
  ].forEach(backdrop => {
    backdrop.addEventListener("click", event => {
      if (event.target === backdrop) {
        backdrop.classList.add("hidden");
      }
    });
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeCreateModal();
      closeDetails();
    }

    if (
      (event.metaKey || event.ctrlKey) &&
      event.key.toLowerCase() === "k"
    ) {
      event.preventDefault();
      document.getElementById("globalSearch").focus();
    }
  });
}

function init() {
  document.getElementById("todayLabel").textContent =
    new Date().toLocaleDateString("en", {
      weekday: "long",
      month: "long",
      day: "numeric"
    }).toUpperCase();

  bindEvents();
  render();
}

init();