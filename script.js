
// ==========================================
// Configuration
// ==========================================

const STORAGE_KEY = 'helpdesk_tickets_v2';
const CURRENT_AGENT = 'Visvanth Sukumar';

const TEAM = [
    'Visvanth Sukumar',
    'Alex Morgan',
    'Priya Nair',
    'Jordan Lee'
];

const STAGES = [
    'Open',
    'In Progress',
    'Waiting for Response',
    'Resolved',
    'Closed'
];

const SLA_HOURS = {
    Urgent: 4,
    High: 8,
    Medium: 24,
    Low: 72
};


// ==========================================
// Application State
// ==========================================

let tickets = loadTickets();
let activeView = 'overview';
let overviewStatus = 'All';
let selectedTicketId = null;
let toastTimer;
let notifications = [];


// ==========================================
// Data Storage
// ==========================================

function loadTickets() {
    try {
        const data = JSON.parse(
            localStorage.getItem(STORAGE_KEY) || '[]'
        );

        return Array.isArray(data)
            ? data.map(t => ({
                ...t,
                activity: Array.isArray(t.activity) ? t.activity : [],
                comments: Array.isArray(t.comments) ? t.comments : [],
                notes: Array.isArray(t.notes) ? t.notes : [],
                escalation: t.escalation || null,
                resolution: t.resolution || null
            }))
            : [];

    } catch {
        return [];
    }
}

function saveTickets() {
    localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(tickets)
    );
}


// ==========================================
// Utility Functions
// ==========================================

function esc(v = '') {
    return String(v).replace(/[&<>"']/g, c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[c]));
}

function initials(n = '') {
    return n
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(x => x[0])
        .join('')
        .toUpperCase() || 'NA';
}

function fmtDate(ts, withTime = false) {
    return new Date(ts).toLocaleString(
        [],
        withTime
            ? {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                hour: 'numeric',
                minute: '2-digit'
            }
            : {
                day: 'numeric',
                month: 'short',
                year: 'numeric'
            }
    );
}

function ago(ts) {
    const m = Math.max(
        1,
        Math.floor((Date.now() - ts) / 60000)
    );

    if (m < 60) return `${m}m ago`;
    if (m < 1440) return `${Math.floor(m / 60)}h ago`;

    return `${Math.floor(m / 1440)}d ago`;
}


// ==========================================
// SLA Functions
// ==========================================

function dueAt(t) {
    return t.dueAt || (
        (t.createdAt || Date.now()) +
        (SLA_HOURS[t.priority] || 24) * 3600000
    );
}

function slaState(t) {
    if (['Resolved', 'Closed'].includes(t.status)) {
        return {
            label: 'Met / stopped',
            cls: 'sla-ok'
        };
    }

    const left = dueAt(t) - Date.now();

    if (left < 0) {
        return {
            label: `Overdue ${Math.floor(-left / 3600000)}h`,
            cls: 'sla-late'
        };
    }

    if (left < 4 * 3600000) {
        return {
            label: `Due in ${Math.max(1, Math.floor(left / 3600000))}h`,
            cls: 'sla-warn'
        };
    }

    return {
        label: `${Math.ceil(left / 3600000)}h left`,
        cls: 'sla-ok'
    };
}


// ==========================================
// Activity and Notifications
// ==========================================

function activity(t, action, details) {
    const item = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        action,
        details,
        actor: CURRENT_AGENT,
        timestamp: Date.now()
    };

    t.activity.push(item);

    notifications.unshift({
        title: action,
        details: `${t.id} · ${details}`,
        timestamp: item.timestamp
    });

    notifications = notifications.slice(0, 20);
}

function toast(msg) {
    const el = document.getElementById('toast');

    el.textContent = msg;
    el.classList.add('show');

    clearTimeout(toastTimer);

    toastTimer = setTimeout(
        () => el.classList.remove('show'),
        2500
    );
}


// ==========================================
// Ticket Badge Rendering
// ==========================================

function statusClass(s) {
    return s === 'Open'
        ? 'status-open'
        : s === 'In Progress'
            ? 'status-progress'
            : s === 'Waiting for Response'
                ? 'status-waiting'
                : s === 'Resolved'
                    ? 'status-resolved'
                    : 'status-closed';
}

function statusPill(s) {
    return `
        <span class="status-pill ${statusClass(s)}">
            ${esc(s)}
        </span>
    `;
}

function priorityPill(p) {
    return `
        <span class="priority-pill priority-${String(p || 'Medium').toLowerCase()}">
            ${esc(p || 'Medium')}
        </span>
    `;
}

function slaPill(t) {
    const x = slaState(t);

    return `
        <span class="sla-pill ${x.cls}">
            ${esc(x.label)}
        </span>
    `;
}

function ticketCell(t) {
    return `
        <div class="ticket-cell">
            <span class="ticket-mark">▤</span>

            <span class="ticket-copy">
                <b>${esc(t.title)}</b>
                <small>${esc(t.id)} · ${esc(t.category)}</small>
            </span>
        </div>
    `;
}


// ==========================================
// Dashboard Statistics
// ==========================================

function getCounts() {
    return {
        total: tickets.length,

        open: tickets.filter(
            t => t.status === 'Open'
        ).length,

        progress: tickets.filter(
            t => t.status === 'In Progress'
        ).length,

        resolved: tickets.filter(
            t => ['Resolved', 'Closed'].includes(t.status)
        ).length
    };
}

function renderStats() {
    const c = getCounts();

    document.getElementById('totalStat').textContent = c.total;
    document.getElementById('openStat').textContent = c.open;
    document.getElementById('progressStat').textContent = c.progress;
    document.getElementById('resolvedStat').textContent = c.resolved;

    document.getElementById('navTicketCount').textContent = c.total;

    document.getElementById('overdueCount').textContent =
        `${tickets.filter(t => slaState(t).cls === 'sla-late').length} overdue`;

    document.getElementById('unassignedCount').textContent =
        `${tickets.filter(t => !t.assignee || t.assignee === 'Unassigned').length} unassigned`;
}


// ==========================================
// Table Rendering
// ==========================================

function renderRows(list, target, compact = false) {
    const el = document.getElementById(target);

    el.innerHTML = list.map(t => compact
        ? `
            <tr data-id="${esc(t.id)}">
                <td>${ticketCell(t)}</td>

                <td>
                    <div class="requester-cell">
                        <span class="mini-avatar">${initials(t.requester)}</span>
                        ${esc(t.requester)}
                    </div>
                </td>

                <td>${priorityPill(t.priority)}</td>
                <td>${statusPill(t.status)}</td>
                <td>${ago(t.updatedAt)}</td>
            </tr>
        `
        : `
            <tr data-id="${esc(t.id)}">
                <td>${ticketCell(t)}</td>

                <td>
                    <div class="requester-cell">
                        <span class="mini-avatar">${initials(t.requester)}</span>
                        ${esc(t.requester)}
                    </div>
                </td>

                <td>${esc(t.category)}</td>
                <td>${esc(t.assignee || 'Unassigned')}</td>
                <td>${priorityPill(t.priority)}</td>
                <td>${statusPill(t.status)}</td>
                <td>${slaPill(t)}</td>
            </tr>
        `
    ).join('');
}


// ==========================================
// Overview Rendering
// ==========================================

function renderOverview() {
    let list = tickets
        .filter(t => overviewStatus === 'All' || t.status === overviewStatus)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 7);

    renderRows(list, 'overviewTableBody', true);

    document.getElementById('overviewEmpty')
        .classList.toggle('hidden', list.length > 0);
}


// ==========================================
// Ticket Search and Filtering
// ==========================================

function getFiltered() {
    const q = (
        document.getElementById('ticketSearch').value || ''
    ).toLowerCase().trim();

    const s = document.getElementById('statusFilter').value;
    const p = document.getElementById('priorityFilter').value;
    const a = document.getElementById('assigneeFilter').value;

    return tickets
        .filter(t =>
            (
                !q ||
                [
                    t.id,
                    t.title,
                    t.requester,
                    t.email,
                    t.category,
                    t.description
                ].some(v =>
                    String(v || '').toLowerCase().includes(q)
                )
            ) &&
            (s === 'All' || t.status === s) &&
            (p === 'All' || t.priority === p) &&
            (
                a === 'All' ||
                (
                    a === 'Unassigned'
                        ? (!t.assignee || t.assignee === 'Unassigned')
                        : t.assignee === a
                )
            )
        )
        .sort((x, y) => y.updatedAt - x.updatedAt);
}

function renderInbox() {
    let list = getFiltered();

    renderRows(list, 'allTicketsBody');

    document.getElementById('ticketsEmpty')
        .classList.toggle('hidden', list.length > 0);

    document.getElementById('ticketCountLabel').textContent =
        `Showing ${list.length} of ${tickets.length} requests`;
}


// ==========================================
// Priority Overview
// ==========================================

function renderPriority() {
    const items = ['Urgent', 'High', 'Medium', 'Low'].map(p => ({
        p,
        n: tickets.filter(
            t => t.priority === p &&
                !['Resolved', 'Closed'].includes(t.status)
        ).length
    }));

    const max = Math.max(1, ...items.map(x => x.n));

    document.getElementById('priorityList').innerHTML =
        items.map(x => `
            <div class="priority-row">
                <span>${x.p}</span>

                <div class="priority-track">
                    <div
                        class="priority-fill fill-${x.p.toLowerCase()}"
                        style="width:${x.n / max * 100}%"
                    ></div>
                </div>

                <strong>${x.n}</strong>
            </div>
        `).join('');
}


// ==========================================
// Kanban Board
// ==========================================

function renderBoard() {
    const board = document.getElementById('kanbanBoard');

    board.innerHTML = STAGES.map(s => {
        const list = tickets
            .filter(t => t.status === s)
            .sort((a, b) => b.updatedAt - a.updatedAt);

        return `
            <section class="kanban-column" data-stage="${esc(s)}">
                <div class="kanban-head">
                    <b>${esc(s)}</b>
                    <span>${list.length}</span>
                </div>

                <div class="kanban-cards">
                    ${
                        list.length
                            ? list.map(t => `
                                <article
                                    class="kanban-card"
                                    draggable="true"
                                    data-id="${esc(t.id)}"
                                >
                                    <span class="ticket-id">${esc(t.id)}</span>

                                    <h4>${esc(t.title)}</h4>

                                    ${priorityPill(t.priority)}

                                    <div class="kanban-meta">
                                        <small>${esc(t.assignee || 'Unassigned')}</small>
                                        <small>${slaState(t).label}</small>
                                    </div>
                                </article>
                            `).join('')
                            : '<div class="kanban-empty">Drop a ticket here</div>'
                    }
                </div>
            </section>
        `;
    }).join('');


    // Drag-and-drop event handling

    board.querySelectorAll('.kanban-card').forEach(card => {
        card.addEventListener('dragstart', e => {
            e.dataTransfer.setData('text/plain', card.dataset.id);
            card.classList.add('dragging');
        });
    });

    board.querySelectorAll('.kanban-column').forEach(col => {
        col.addEventListener('dragover', e => {
            e.preventDefault();
            col.classList.add('drag-over');
        });

        col.addEventListener('dragleave', () => {
            col.classList.remove('drag-over');
        });

        col.addEventListener('drop', e => {
            e.preventDefault();
            col.classList.remove('drag-over');

            const id = e.dataTransfer.getData('text/plain');

            if (id) {
                changeStatus(id, col.dataset.stage);
            }
        });
    });

    board.querySelectorAll('.kanban-card').forEach(c => {
        c.addEventListener('click', () => {
            openDetails(c.dataset.id);
        });
    });
}


// ==========================================
// Reports and Analytics
// ==========================================

function renderReports() {
    const c = getCounts();
    const done = c.resolved;

    const rate = c.total
        ? Math.round(done / c.total * 100)
        : 0;

    document.getElementById('resolutionRate').textContent = `${rate}%`;
    document.getElementById('resolutionBar').style.width = `${rate}%`;

    document.getElementById('highPriorityCount').textContent =
        tickets.filter(t => ['Urgent', 'High'].includes(t.priority)).length;

    document.getElementById('activeWorkload').textContent =
        tickets.filter(t => !['Resolved', 'Closed'].includes(t.status)).length;


    const make = (items, total) => items.map(
        ([label, n, color]) => `
            <div class="breakdown-row">
                <span>${label}</span>

                <div class="priority-track">
                    <div
                        class="priority-fill"
                        style="width:${total ? n / total * 100 : 0}%;background:${color}"
                    ></div>
                </div>

                <strong>${n}</strong>
            </div>
        `
    ).join('');


    document.getElementById('statusBreakdown').innerHTML = make(
        STAGES.map((s, i) => [
            s,
            tickets.filter(t => t.status === s).length,
            ['#d5a04c', '#6c87e8', '#9b80d1', '#54a88a', '#99a4b2'][i]
        ]),
        tickets.length
    );

    document.getElementById('priorityBreakdown').innerHTML = make(
        ['Urgent', 'High', 'Medium', 'Low'].map((p, i) => [
            p,
            tickets.filter(t => t.priority === p).length,
            ['#c95c63', '#dd896a', '#e2b35d', '#65b297'][i]
        ]),
        tickets.length
    );
}


// ==========================================
// Main Render Function
// ==========================================

function render() {
    renderStats();
    renderOverview();
    renderInbox();
    renderPriority();
    renderBoard();
    renderReports();
}


// ==========================================
// Navigation and Views
// ==========================================

function setView(view) {
    activeView = view;

    const ids = {
        overview: 'overviewPanels',
        tickets: 'ticketsView',
        board: 'boardView',
        reports: 'reportsView'
    };

    Object.entries(ids).forEach(([k, id]) => {
        document.getElementById(id)
            .classList.toggle('hidden', k !== view);
    });


    if (view === 'mywork' || view === 'unassigned') {
        document.getElementById('ticketsView').classList.remove('hidden');
        document.getElementById('overviewPanels').classList.add('hidden');
        document.getElementById('boardView').classList.add('hidden');
        document.getElementById('reportsView').classList.add('hidden');

        document.getElementById('ticketsHeading').textContent =
            view === 'mywork'
                ? 'Assigned to me'
                : 'Unassigned requests';

        document.getElementById('assigneeFilter').value =
            view === 'mywork'
                ? CURRENT_AGENT
                : 'Unassigned';

        document.getElementById('statusFilter').value = 'All';
        document.getElementById('priorityFilter').value = 'All';
        document.getElementById('ticketSearch').value = '';

    } else {
        document.getElementById('ticketsHeading').textContent = 'All tickets';
    }


    document.querySelectorAll('.nav-link').forEach(b => {
        b.classList.toggle('active', b.dataset.view === view);
    });

    document.getElementById('breadcrumbCurrent').textContent =
        view === 'mywork'
            ? 'Assigned to me'
            : view === 'unassigned'
                ? 'Unassigned'
                : view[0].toUpperCase() + view.slice(1);

    document.getElementById('pageTitle').innerHTML =
        view === 'overview'
            ? 'Good morning, Visvanth <span>✦</span>'
            : view === 'tickets'
                ? 'Ticket inbox'
                : view === 'board'
                    ? 'Workflow board'
                    : view === 'reports'
                        ? 'Service analytics'
                        : view === 'mywork'
                            ? 'Assigned to me'
                            : 'Unassigned requests';

    document.getElementById('pageSubtitle').textContent =
        view === 'overview'
            ? 'Here’s the pulse of your support operation.'
            : view === 'tickets'
                ? 'Search, filter and manage every support request.'
                : view === 'board'
                    ? 'Move requests through each stage.'
                    : 'A clear view of your support workload.';

    document.getElementById('statsGrid')
        .classList.toggle('hidden', view !== 'overview');

    document.getElementById('pageHeading')
        ?.classList.toggle('hidden', false);

    renderInbox();

    document.getElementById('sidebar').classList.remove('open');
}


// ==========================================
// Create and Edit Tickets
// ==========================================

function openCreate(ticket = null) {
    const form = document.getElementById('ticketForm');

    form.reset();

    document.getElementById('editingId').value = ticket?.id || '';

    document.getElementById('modalTitle').textContent =
        ticket ? 'Edit ticket' : 'Create a ticket';

    document.getElementById('saveTicketBtn').textContent =
        ticket ? 'Save changes →' : 'Create request →';


    if (ticket) {
        ticketTitle.value = ticket.title;
        requesterName.value = ticket.requester;
        requesterEmail.value = ticket.email;
        ticketCategory.value = ticket.category;
        ticketPriority.value = ticket.priority;
        ticketAssignee.value = ticket.assignee || 'Unassigned';
        ticketStatus.value = ticket.status;
        ticketDescription.value = ticket.description;
    }

    document.getElementById('ticketModal').classList.remove('hidden');
}

function closeCreate() {
    document.getElementById('ticketModal').classList.add('hidden');
}

function makeId() {
    const n = tickets.reduce(
        (m, t) => Math.max(
            m,
            Number(String(t.id).replace(/\D/g, '')) || 0
        ),
        1000
    ) + 1;

    return `HD-${n}`;
}

function saveTicket(e) {
    e.preventDefault();

    const id = editingId.value;
    const old = tickets.find(t => t.id === id);
    const now = Date.now();

    const data = {
        title: ticketTitle.value.trim(),
        requester: requesterName.value.trim(),
        email: requesterEmail.value.trim(),
        category: ticketCategory.value,
        priority: ticketPriority.value,
        assignee: ticketAssignee.value,
        status: ticketStatus.value,
        description: ticketDescription.value.trim()
    };


    if (old) {
        Object.assign(old, data, {
            updatedAt: now
        });

        activity(
            old,
            'Ticket details updated',
            'Request information was edited.'
        );

        toast('Ticket updated.');

    } else {
        const t = {
            ...data,
            id: makeId(),
            createdAt: now,
            updatedAt: now,
            dueAt: now + (SLA_HOURS[data.priority] || 24) * 3600000,
            activity: [],
            comments: [],
            notes: [],
            escalation: null,
            resolution: null
        };

        tickets.unshift(t);

        activity(
            t,
            'Ticket created',
            `${t.title} was created.`
        );

        toast('Ticket created.');
    }

    saveTickets();
    closeCreate();
    render();

    if (old) {
        openDetails(old.id);
    }
}


// ==========================================
// Ticket Status Management
// ==========================================

function changeStatus(id, status) {
    const t = tickets.find(x => x.id === id);

    if (!t || t.status === status) return;

    t.status = status;
    t.updatedAt = Date.now();

    activity(
        t,
        'Status changed',
        `Status changed to ${status}.`
    );

    saveTickets();
    render();

    if (selectedTicketId === id) {
        openDetails(id);
    }

    toast(`Ticket moved to ${status}.`);
}


// ==========================================
// Ticket Activity Timeline
// ==========================================

function renderActivity(t) {
    const list = [...(t.activity || [])]
        .sort((a, b) => b.timestamp - a.timestamp);

    document.getElementById('activityTimeline').innerHTML =
        list.length
            ? list.map(a => `
                <div class="activity-item">
                    <span class="activity-marker"></span>

                    <div class="activity-content">
                        <div class="activity-heading">
                            <b>${esc(a.action)}</b>
                            <time>${fmtDate(a.timestamp, true)}</time>
                        </div>

                        <span class="activity-actor">
                            ${esc(a.actor || CURRENT_AGENT)}
                        </span>

                        <p>${esc(a.details || '')}</p>
                    </div>
                </div>
            `).join('')
            : '<div class="activity-empty">No activity recorded yet.</div>';
}


// ==========================================
// Conversation and Internal Notes
// ==========================================

function renderComments(t) {
    document.getElementById('conversationList').innerHTML =
        (t.comments || []).length
            ? t.comments.map(c => `
                <article class="message-card ${c.actor === CURRENT_AGENT ? 'agent' : ''}">
                    <div class="message-head">
                        <b>${esc(c.actor)}</b>
                        <time>${fmtDate(c.timestamp, true)}</time>
                    </div>

                    <p>${esc(c.text)}</p>
                </article>
            `).join('')
            : '<div class="activity-empty">No conversation yet. Send the first update to the requester.</div>';


    document.getElementById('notesList').innerHTML =
        (t.notes || []).length
            ? t.notes.map(n => `
                <article class="note-card">
                    <div class="message-head">
                        <b>${esc(n.actor)}</b>
                        <time>${fmtDate(n.timestamp, true)}</time>
                    </div>

                    <p>${esc(n.text)}</p>
                </article>
            `).join('')
            : '<div class="activity-empty">No internal notes yet. Add a private note for your team.</div>';
}


// ==========================================
// Resolution Management
// ==========================================

function renderResolution(t) {
    const el = document.getElementById('resolutionContent');

    el.innerHTML = t.resolution
        ? `
            <div class="resolution-summary">
                <b>✓ ${esc(t.resolution.category || 'Resolution saved')}</b>

                <p>${esc(t.resolution.text || 'No summary supplied.')}</p>

                <small>
                    ${fmtDate(t.resolution.timestamp || Date.now(), true)}
                </small>
            </div>
        `
        : `
            <div class="activity-empty">
                No resolution has been recorded. Add the resolution category
                and summary below when the issue is fixed.
            </div>
        `;

    document.getElementById('resolutionCategory').value =
        t.resolution?.category || '';

    document.getElementById('resolutionText').value =
        t.resolution?.text || '';
}


// ==========================================
// Ticket Details Modal
// ==========================================

function openDetails(id) {
    const t = tickets.find(x => x.id === id);

    if (!t) return;

    selectedTicketId = id;

    document.getElementById('detailId').textContent =
        `${t.id} · ${t.category.toUpperCase()}`;

    document.getElementById('detailTitle').textContent = t.title;

    document.getElementById('detailMeta').textContent =
        `Created ${fmtDate(t.createdAt)} by ${t.requester}`;

    document.getElementById('detailDescription').textContent =
        t.description;

    document.getElementById('detailStatus').innerHTML =
        statusPill(t.status);

    document.getElementById('detailPriority').innerHTML =
        priorityPill(t.priority);

    document.getElementById('factRequester').textContent =
        t.requester;

    document.getElementById('factEmail').textContent =
        t.email;

    document.getElementById('factCategory').textContent =
        t.category;

    document.getElementById('factCreated').textContent =
        fmtDate(t.createdAt);

    document.getElementById('factEscalation').textContent =
        t.escalation
            ? `${t.escalation.level} · ${t.escalation.reason}`
            : 'Not escalated';

    document.getElementById('factSla').textContent =
        fmtDate(dueAt(t), true);

    document.getElementById('factSlaState').innerHTML =
        slaPill(t);

    document.getElementById('detailAssignee').value =
        t.assignee || 'Unassigned';

    document.getElementById('resolveTicketBtn').textContent =
        t.status === 'Resolved' || t.status === 'Closed'
            ? 'Reopen request ↗'
            : 'Mark resolved ✓';

    document.getElementById('reopenTicketBtn').style.visibility =
        ['Resolved', 'Closed'].includes(t.status)
            ? 'visible'
            : 'hidden';

    renderActivity(t);
    renderComments(t);
    renderResolution(t);

    switchTab('conversation');

    document.getElementById('detailModal').classList.remove('hidden');
}

function closeDetails() {
    document.getElementById('detailModal').classList.add('hidden');
}


// ==========================================
// Ticket Detail Tabs
// ==========================================

function switchTab(tab) {
    document.querySelectorAll('.detail-tab').forEach(b => {
        b.classList.toggle('active', b.dataset.tab === tab);
    });

    [
        'conversation',
        'notes',
        'activity',
        'resolution'
    ].forEach(x => {
        document.getElementById(
            `tab${x[0].toUpperCase() + x.slice(1)}`
        ).classList.toggle('hidden', x !== tab);
    });
}


// ==========================================
// Replies and Internal Notes
// ==========================================

function addMessage(kind, text) {
    const t = tickets.find(x => x.id === selectedTicketId);

    if (!t) return;

    const arr = kind === 'note'
        ? t.notes
        : t.comments;

    arr.push({
        actor: CURRENT_AGENT,
        text,
        timestamp: Date.now()
    });

    t.updatedAt = Date.now();

    activity(
        t,
        kind === 'note'
            ? 'Internal note added'
            : 'Requester reply sent',
        text.slice(0, 110)
    );

    saveTickets();

    renderComments(t);
    renderActivity(t);
    render();

    toast(
        kind === 'note'
            ? 'Internal note saved.'
            : 'Reply added to conversation.'
    );
}


// ==========================================
// Resolve and Reopen Tickets
// ==========================================

function toggleResolve() {
    const t = tickets.find(x => x.id === selectedTicketId);

    if (!t) return;

    if (['Resolved', 'Closed'].includes(t.status)) {
        changeStatus(t.id, 'Open');

    } else {
        if (!t.resolution) {
            switchTab('resolution');

            toast('Add resolution details before completing the request.');

            return;
        }

        changeStatus(t.id, 'Resolved');
    }
}


// ==========================================
// Delete Ticket
// ==========================================

function deleteTicket() {
    const t = tickets.find(x => x.id === selectedTicketId);

    if (!t || !confirm(`Delete ${t.id}? This cannot be undone.`)) {
        return;
    }

    tickets = tickets.filter(x => x.id !== selectedTicketId);

    saveTickets();
    closeDetails();
    render();

    toast('Ticket deleted.');
}


// ==========================================
// Notifications
// ==========================================

function showNotifications() {
    document.getElementById('notificationList').innerHTML =
        notifications.length
            ? notifications.map(n => `
                <div class="notification-item">
                    <i></i>

                    <span>
                        <b>${esc(n.title)}</b>

                        <small>
                            ${esc(n.details)} · ${ago(n.timestamp)}
                        </small>
                    </span>
                </div>
            `).join('')
            : `
                <div class="activity-empty">
                    No new notifications yet. Ticket activity will appear here.
                </div>
            `;

    document.getElementById('notificationModal')
        .classList.remove('hidden');

    document.getElementById('notificationDot').style.display = 'none';
}


// ==========================================
// Event Listeners
// ==========================================

function bind() {

    // Navigation

    document.querySelectorAll('.nav-link').forEach(b => {
        b.addEventListener('click', () => {
            setView(b.dataset.view);
        });
    });


    // Create Ticket Buttons

    ['newTicketBtn', 'newTicketBtn2'].forEach(id => {
        document.getElementById(id).addEventListener('click', () => {
            openCreate();
        });
    });

    document.getElementById('emptyCreate')
        .addEventListener('click', () => openCreate());

    document.getElementById('viewAllBtn')
        .addEventListener('click', () => setView('tickets'));

    document.getElementById('focusUnassigned')
        .addEventListener('click', () => setView('unassigned'));


    // Ticket Creation Modal

    document.getElementById('closeModal')
        .addEventListener('click', closeCreate);

    document.getElementById('cancelModal')
        .addEventListener('click', closeCreate);

    document.getElementById('ticketForm')
        .addEventListener('submit', saveTicket);


    // Ticket Details Modal

    document.getElementById('closeDetail')
        .addEventListener('click', closeDetails);

    document.getElementById('editTicketBtn')
        .addEventListener('click', () => {
            const t = tickets.find(x => x.id === selectedTicketId);

            if (t) {
                closeDetails();
                openCreate(t);
            }
        });

    document.getElementById('deleteTicketBtn')
        .addEventListener('click', deleteTicket);

    document.getElementById('resolveTicketBtn')
        .addEventListener('click', toggleResolve);

    document.getElementById('reopenTicketBtn')
        .addEventListener('click', () => {
            changeStatus(selectedTicketId, 'Open');
        });

    document.getElementById('closeTicketBtn')
        .addEventListener('click', () => {
            changeStatus(selectedTicketId, 'Closed');
        });


    // Ticket Assignment

    document.getElementById('detailAssignee')
        .addEventListener('change', e => {
            const t = tickets.find(x => x.id === selectedTicketId);

            if (!t) return;

            const before = t.assignee || 'Unassigned';

            t.assignee = e.target.value;
            t.updatedAt = Date.now();

            activity(
                t,
                'Assignment changed',
                `${before} → ${t.assignee}`
            );

            saveTickets();
            render();
            openDetails(t.id);

            toast('Assignee updated.');
        });


    // Escalation Modal

    document.getElementById('escalateBtn')
        .addEventListener('click', () => {
            document.getElementById('escalationModal')
                .classList.remove('hidden');
        });

    document.getElementById('closeEscalation')
        .addEventListener('click', () => {
            document.getElementById('escalationModal')
                .classList.add('hidden');
        });

    document.getElementById('cancelEscalation')
        .addEventListener('click', () => {
            document.getElementById('escalationModal')
                .classList.add('hidden');
        });

    document.getElementById('escalationForm')
        .addEventListener('submit', e => {
            e.preventDefault();

            const t = tickets.find(x => x.id === selectedTicketId);

            if (!t) return;

            t.escalation = {
                level: escalationLevel.value,
                reason: escalationReason.value.trim(),
                timestamp: Date.now()
            };

            t.updatedAt = Date.now();

            activity(
                t,
                'Request escalated',
                `${t.escalation.level}: ${t.escalation.reason}`
            );

            saveTickets();

            document.getElementById('escalationModal')
                .classList.add('hidden');

            render();
            openDetails(t.id);

            toast('Request escalated.');
        });


    // Replies

    document.getElementById('replyForm')
        .addEventListener('submit', e => {
            e.preventDefault();

            const v = replyText.value.trim();

            if (!v) return;

            addMessage('reply', v);

            replyText.value = '';
        });


    // Internal Notes

    document.getElementById('noteForm')
        .addEventListener('submit', e => {
            e.preventDefault();

            const v = noteText.value.trim();

            if (!v) return;

            addMessage('note', v);

            noteText.value = '';
        });


    // Resolution Form

    document.getElementById('resolutionForm')
        .addEventListener('submit', e => {
            e.preventDefault();

            const t = tickets.find(x => x.id === selectedTicketId);

            if (!t) return;

            const category = resolutionCategory.value;
            const text = resolutionText.value.trim();

            if (!category || !text) {
                toast('Choose a category and enter a resolution summary.');
                return;
            }

            t.resolution = {
                category,
                text,
                timestamp: Date.now()
            };

            t.updatedAt = Date.now();

            activity(
                t,
                'Resolution recorded',
                `${category}: ${text}`
            );

            saveTickets();

            renderResolution(t);
            renderActivity(t);
            render();

            toast('Resolution details saved.');
        });


    // Detail Tabs

    document.getElementById('detailTabs')
        .addEventListener('click', e => {
            const b = e.target.closest('[data-tab]');

            if (b) {
                switchTab(b.dataset.tab);
            }
        });


    // Search and Filters

    [
        'ticketSearch',
        'statusFilter',
        'priorityFilter',
        'assigneeFilter'
    ].forEach(id => {
        document.getElementById(id).addEventListener(
            id === 'ticketSearch' ? 'input' : 'change',
            renderInbox
        );
    });

    document.getElementById('resetFilters')
        .addEventListener('click', () => {
            ticketSearch.value = '';
            statusFilter.value = 'All';
            priorityFilter.value = 'All';
            assigneeFilter.value = 'All';

            renderInbox();
        });


    // Global Search

    document.getElementById('globalSearch')
        .addEventListener('input', e => {
            ticketSearch.value = e.target.value;

            setView('tickets');
            renderInbox();
        });


    // Table Row Click Events

    document.getElementById('overviewTableBody')
        .addEventListener('click', e => {
            const row = e.target.closest('tr[data-id]');

            if (row) {
                openDetails(row.dataset.id);
            }
        });

    document.getElementById('allTicketsBody')
        .addEventListener('click', e => {
            const row = e.target.closest('tr[data-id]');

            if (row) {
                openDetails(row.dataset.id);
            }
        });


    // Notifications

    document.getElementById('notificationBtn')
        .addEventListener('click', showNotifications);

    document.getElementById('closeNotifications')
        .addEventListener('click', () => {
            document.getElementById('notificationModal')
                .classList.add('hidden');
        });


    // Mobile Navigation

    document.getElementById('mobileMenu')
        .addEventListener('click', () => {
            document.getElementById('sidebar')
                .classList.toggle('open');
        });


    // Modal Backdrop Click

    document.querySelectorAll('.modal-backdrop').forEach(b => {
        b.addEventListener('click', e => {
            if (e.target === b) {
                b.classList.add('hidden');
            }
        });
    });


    // Keyboard Shortcuts

    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            document.querySelectorAll('.modal-backdrop').forEach(m => {
                m.classList.add('hidden');
            });
        }

        if (
            (e.metaKey || e.ctrlKey) &&
            e.key.toLowerCase() === 'k'
        ) {
            e.preventDefault();
            globalSearch.focus();
        }
    });
}


// ==========================================
// Application Initialization
// ==========================================

function init() {
    const d = new Date();

    todayLabel.textContent = d.toLocaleDateString(
        'en',
        {
            weekday: 'long',
            month: 'long',
            day: 'numeric'
        }
    ).toUpperCase();

    bind();
    render();
}

init();
