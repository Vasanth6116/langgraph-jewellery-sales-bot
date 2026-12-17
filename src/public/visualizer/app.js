// Actual architecture nodes matching the jewellery-sales-automation codebase
const NODES = [
  { id: 'telegram', label: 'Telegram Bot', type: 'EXTERNAL', x: 40, y: 290, w: 155, h: 72 },
  { id: 'backend', label: 'Express & Handlers', type: 'API', x: 255, y: 290, w: 165, h: 72 },
  { id: 'orchestrator', label: 'LangGraph Workflow', type: 'ORCHESTRATOR', x: 480, y: 290, w: 175, h: 72 },

  // 4 AI Agents
  { id: 'agent_understand', label: 'Understanding Agent', type: 'AI AGENT', x: 730, y: 70, w: 175, h: 68 },
  { id: 'agent_research', label: 'Research Agent', type: 'AI AGENT', x: 730, y: 200, w: 175, h: 68 },
  { id: 'agent_sales', label: 'Sales Agent', type: 'AI AGENT', x: 730, y: 340, w: 175, h: 68 },
  { id: 'agent_relationship', label: 'Relationship Agent', type: 'AI AGENT', x: 730, y: 480, w: 175, h: 68 },

  // Downstream Services, Tools, LLM, DB, Queue
  { id: 'gemini', label: 'Gemini LLM', type: 'LLM SERVICE', x: 965, y: 70, w: 140, h: 68 },
  { id: 'catalogue', label: 'Catalogue Tool', type: 'TOOL', x: 965, y: 200, w: 140, h: 68 },
  { id: 'pricing', label: 'Pricing Tool', type: 'TOOL', x: 965, y: 300, w: 140, h: 64 },
  { id: 'pdf', label: 'PDF Service', type: 'SERVICE', x: 965, y: 390, w: 140, h: 64 },
  { id: 'bullmq', label: 'BullMQ / Redis', type: 'QUEUE', x: 965, y: 480, w: 140, h: 68 },
  { id: 'mongodb', label: 'MongoDB (enquiries)', type: 'DATABASE', x: 255, y: 500, w: 165, h: 72 },
];

const EDGES = [
  { from: 'telegram', to: 'backend' },
  { from: 'backend', to: 'telegram' },
  { from: 'backend', to: 'mongodb' },
  { from: 'backend', to: 'orchestrator' },
  { from: 'orchestrator', to: 'agent_understand' },
  { from: 'agent_understand', to: 'orchestrator' },
  { from: 'orchestrator', to: 'agent_research' },
  { from: 'agent_research', to: 'orchestrator' },
  { from: 'orchestrator', to: 'agent_sales' },
  { from: 'agent_sales', to: 'orchestrator' },
  { from: 'orchestrator', to: 'agent_relationship' },
  { from: 'agent_relationship', to: 'orchestrator' },
  { from: 'agent_understand', to: 'gemini' },
  { from: 'gemini', to: 'agent_understand' },
  { from: 'agent_relationship', to: 'gemini' },
  { from: 'agent_research', to: 'catalogue' },
  { from: 'agent_sales', to: 'pricing' },
  { from: 'agent_sales', to: 'pdf' },
  { from: 'agent_sales', to: 'bullmq' },
];

const state = {
  events: [],
  enquiries: new Set(),
  selectedEnquiry: 'all',
  selectedTraceId: null,
  totals: { messages: 0, success: 0, failed: 0 },
  pan: { x: 0, y: 0, scale: 1 },
};

const nodeMap = new Map(NODES.map((n) => [n.id, n]));
const edgeKey = (from, to) => `${from}->${to}`;

function createSvgElement(tag, attrs = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  return el;
}

function renderArchitecture() {
  const edgesLayer = document.getElementById('edges-layer');
  const nodesLayer = document.getElementById('nodes-layer');
  edgesLayer.innerHTML = '';
  nodesLayer.innerHTML = '';

  // Render edges
  EDGES.forEach(({ from, to }) => {
    const a = nodeMap.get(from);
    const b = nodeMap.get(to);
    if (!a || !b) return;

    const x1 = a.x + a.w / 2;
    const y1 = a.y + a.h / 2;
    const x2 = b.x + b.w / 2;
    const y2 = b.y + b.h / 2;

    const dx = (x2 - x1) * 0.45;
    const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

    const path = createSvgElement('path', {
      id: `edge-${edgeKey(from, to)}`,
      class: 'arch-edge',
      d,
      'marker-end': 'url(#arrow-grey)',
    });
    edgesLayer.appendChild(path);
  });

  // Render nodes
  NODES.forEach((node) => {
    const g = createSvgElement('g', {
      id: `node-${node.id}`,
      class: 'node-group',
      transform: `translate(${node.x}, ${node.y})`,
    });

    const rect = createSvgElement('rect', {
      class: 'node-box',
      width: node.w,
      height: node.h,
    });

    const typeText = createSvgElement('text', {
      class: 'node-type',
      x: 12,
      y: 18,
    });
    typeText.textContent = node.type;

    const titleText = createSvgElement('text', {
      class: 'node-title',
      x: 12,
      y: 38,
    });
    titleText.textContent = node.label;

    const statusText = createSvgElement('text', {
      class: 'node-status',
      id: `status-${node.id}`,
      x: 12,
      y: 56,
    });
    statusText.textContent = 'Idle';

    g.append(rect, typeText, titleText, statusText);
    nodesLayer.appendChild(g);
  });
}

function clearVisualStates() {
  document.querySelectorAll('.node-group').forEach((el) => {
    el.classList.remove('active', 'completed', 'failed', 'highlighted');
  });
  document.querySelectorAll('.node-status').forEach((el) => {
    el.textContent = 'Idle';
  });
  document.querySelectorAll('.arch-edge').forEach((el) => {
    el.classList.remove('active', 'completed', 'failed', 'highlighted');
    el.setAttribute('marker-end', 'url(#arrow-grey)');
  });
}

function applyEventToDiagram(ev) {
  const fromNode = document.getElementById(`node-${ev.from}`);
  const toNode = document.getElementById(`node-${ev.to}`);
  const edge = document.getElementById(`edge-${edgeKey(ev.from, ev.to)}`);
  const toStatus = document.getElementById(`status-${ev.to}`);

  if (fromNode && ev.status === 'active') {
    fromNode.classList.remove('active');
    fromNode.classList.add('completed');
  }

  if (toNode) {
    toNode.classList.remove('active', 'completed', 'failed');
    toNode.classList.add(ev.status === 'failed' ? 'failed' : ev.status === 'completed' ? 'completed' : 'active');
  }

  if (toStatus && ev.label) {
    toStatus.textContent = ev.label.length > 22 ? ev.label.slice(0, 21) + '…' : ev.label;
  }

  if (edge) {
    edge.classList.remove('active', 'completed', 'failed');
    const cls = ev.status === 'failed' ? 'failed' : ev.status === 'completed' ? 'completed' : 'active';
    edge.classList.add(cls);
    edge.setAttribute('marker-end', ev.status === 'failed' ? 'url(#arrow-red)' : 'url(#arrow-green)');
  }
}

function updatePanels() {
  const filtered = state.selectedEnquiry === 'all'
    ? state.events
    : state.events.filter((e) => e.enquiryId === state.selectedEnquiry);

  document.getElementById('metric-total').textContent = state.totals.messages;
  document.getElementById('metric-success').textContent = state.totals.success;
  document.getElementById('metric-failed').textContent = state.totals.failed;
  document.getElementById('trace-count').textContent = filtered.length;

  const latest = filtered[filtered.length - 1];
  if (latest) {
    document.getElementById('info-active-node').textContent = nodeMap.get(latest.to)?.label || latest.to;
    document.getElementById('info-current-step').textContent = latest.step;
    document.getElementById('info-latest-op').textContent = latest.label || latest.step;
  }

  // Render trace list (newest first)
  const traceList = document.getElementById('trace-list');
  if (filtered.length === 0) {
    traceList.innerHTML = '<div class="empty-state">No events for this selection yet.</div>';
  } else {
    traceList.innerHTML = '';
    [...filtered].reverse().slice(0, 80).forEach((ev) => {
      const item = document.createElement('div');
      item.className = `trace-item ${ev.status === 'failed' ? 'failed' : ''} ${state.selectedTraceId === ev.id ? 'selected' : ''}`;
      const time = new Date(ev.timestamp).toLocaleTimeString();
      item.innerHTML = `
        <div class="trace-top">
          <span>${ev.from} → ${ev.to}</span>
          <span>${time}</span>
        </div>
        <div class="trace-label">${ev.label || ev.step}</div>
      `;
      item.addEventListener('click', () => {
        state.selectedTraceId = ev.id;
        document.querySelectorAll('.highlighted').forEach((el) => el.classList.remove('highlighted'));
        document.getElementById(`node-${ev.from}`)?.classList.add('highlighted');
        document.getElementById(`node-${ev.to}`)?.classList.add('highlighted');
        document.getElementById(`edge-${edgeKey(ev.from, ev.to)}`)?.classList.add('highlighted');
        updatePanels();
      });
      traceList.appendChild(item);
    });
  }

  // Render DB & Queue ops
  const dbEvents = filtered.filter((e) => e.to === 'mongodb' || e.to === 'bullmq');
  document.getElementById('db-count').textContent = dbEvents.length;
  const dbList = document.getElementById('db-list');
  if (dbEvents.length === 0) {
    dbList.innerHTML = '<div class="empty-state">No database operations yet.</div>';
  } else {
    dbList.innerHTML = '';
    [...dbEvents].reverse().slice(0, 30).forEach((ev) => {
      const item = document.createElement('div');
      item.className = 'trace-item';
      const time = new Date(ev.timestamp).toLocaleTimeString();
      item.innerHTML = `
        <div class="trace-top">
          <span>${ev.enquiryId}</span>
          <span>${time}</span>
        </div>
        <div class="trace-label">${ev.label}</div>
      `;
      dbList.appendChild(item);
    });
  }
}

function handleIncomingEvent(ev) {
  state.events.push(ev);
  if (state.events.length > 300) state.events.shift();

  if (ev.enquiryId && ev.enquiryId !== 'system' && !state.enquiries.has(ev.enquiryId)) {
    state.enquiries.add(ev.enquiryId);
    const select = document.getElementById('enquiry-select');
    const opt = document.createElement('option');
    opt.value = ev.enquiryId;
    opt.textContent = ev.enquiryId;
    select.appendChild(opt);
  }

  if (ev.step === 'telegram_in' || ev.step === 'telegram_callback_select' || ev.step === 'telegram_callback_status') {
    state.totals.messages += 1;
  } else if (ev.step === 'telegram_out' || ev.step === 'telegram_out_pdf' || ev.step === 'telegram_out_status') {
    state.totals.success += 1;
  } else if (ev.status === 'failed') {
    state.totals.failed += 1;
  }

  if (state.selectedEnquiry === 'all' || state.selectedEnquiry === ev.enquiryId) {
    applyEventToDiagram(ev);
  }
  updatePanels();
}

function connectSSE() {
  const badge = document.getElementById('conn-badge');
  const text = document.getElementById('conn-text');
  const source = new EventSource('/api/events');

  source.addEventListener('init', (e) => {
    badge.className = 'conn-badge connected';
    text.textContent = 'Live SSE Connected';
    const data = JSON.parse(e.data);
    if (Array.isArray(data.recentEvents)) {
      data.recentEvents.forEach(handleIncomingEvent);
    }
  });

  source.addEventListener('flow', (e) => {
    const ev = JSON.parse(e.data);
    handleIncomingEvent(ev);
  });

  source.onerror = () => {
    badge.className = 'conn-badge disconnected';
    text.textContent = 'Reconnecting...';
  };
}

function setupPanZoom() {
  const viewport = document.getElementById('svg-viewport');
  const group = document.getElementById('pan-zoom-group');
  let dragging = false;
  let startX = 0;
  let startY = 0;

  const applyTransform = () => {
    group.setAttribute('transform', `translate(${state.pan.x}, ${state.pan.y}) scale(${state.pan.scale})`);
  };

  viewport.addEventListener('mousedown', (e) => {
    dragging = true;
    startX = e.clientX - state.pan.x;
    startY = e.clientY - state.pan.y;
  });

  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    state.pan.x = e.clientX - startX;
    state.pan.y = e.clientY - startY;
    applyTransform();
  });

  window.addEventListener('mouseup', () => {
    dragging = false;
  });

  viewport.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    state.pan.scale = Math.min(2, Math.max(0.5, state.pan.scale + delta));
    applyTransform();
  });

  document.getElementById('btn-zoom-in').addEventListener('click', () => {
    state.pan.scale = Math.min(2, state.pan.scale + 0.15);
    applyTransform();
  });

  document.getElementById('btn-zoom-out').addEventListener('click', () => {
    state.pan.scale = Math.max(0.5, state.pan.scale - 0.15);
    applyTransform();
  });

  document.getElementById('btn-reset-view').addEventListener('click', () => {
    state.pan = { x: 0, y: 0, scale: 1 };
    applyTransform();
  });

  document.getElementById('btn-clear-trace').addEventListener('click', () => {
    state.events = [];
    clearVisualStates();
    updatePanels();
  });

  document.getElementById('enquiry-select').addEventListener('change', (e) => {
    state.selectedEnquiry = e.target.value;
    clearVisualStates();
    const filtered = state.selectedEnquiry === 'all'
      ? state.events
      : state.events.filter((ev) => ev.enquiryId === state.selectedEnquiry);
    filtered.forEach(applyEventToDiagram);
    updatePanels();
  });
}

renderArchitecture();
setupPanZoom();
connectSSE();
