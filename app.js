const SVG_NS = "http://www.w3.org/2000/svg";

const TOOL_LABELS = {
  move: "Tool: Move Player",
  eraser: "Tool: Eraser",
  cone: "Tool: Cone",
  note: "Tool: Note",
  "arrow-straight": "Tool: Straight Arrow",
  "arrow-run": "Tool: Cut / Curved Arrow",
  "arrow-pass": "Tool: Pass Arrow (dashed)",
  "arrow-press": "Tool: Pressing Arrow (zigzag)",
  line: "Tool: Screen / Line",
  link: "Tool: Link Teammates (click 2 players)",
  path: "Tool: Passing Path (click 2 players)",
};

const FORMATIONS = {
  "5-out": [
    { role: "PG", x: 465, y: 340 },
    { role: "SG", x: 385, y: 130 },
    { role: "SF", x: 385, y: 550 },
    { role: "PF", x: 205, y: 95 },
    { role: "C", x: 205, y: 585 },
  ],
  "4-out-1-in": [
    { role: "PG", x: 465, y: 340 },
    { role: "SG", x: 380, y: 125 },
    { role: "SF", x: 380, y: 555 },
    { role: "PF", x: 225, y: 110 },
    { role: "C", x: 235, y: 415 },
  ],
  horns: [
    { role: "PG", x: 470, y: 340 },
    { role: "SG", x: 210, y: 95 },
    { role: "SF", x: 210, y: 585 },
    { role: "PF", x: 320, y: 235 },
    { role: "C", x: 320, y: 445 },
  ],
  "2-3-zone": [
    { role: "PG", x: 355, y: 235 },
    { role: "SG", x: 355, y: 445 },
    { role: "SF", x: 185, y: 150 },
    { role: "PF", x: 185, y: 530 },
    { role: "C", x: 160, y: 340 },
  ],
  "3-2-zone": [
    { role: "PG", x: 380, y: 340 },
    { role: "SG", x: 325, y: 155 },
    { role: "SF", x: 325, y: 525 },
    { role: "PF", x: 180, y: 240 },
    { role: "C", x: 180, y: 440 },
  ],
  "1-3-1-zone": [
    { role: "PG", x: 425, y: 340 },
    { role: "SG", x: 290, y: 145 },
    { role: "SF", x: 290, y: 535 },
    { role: "PF", x: 265, y: 340 },
    { role: "C", x: 140, y: 340 },
  ],
};

const state = {
  activeTool: null,
  activeRosterTab: "home",
  courtColor: "#b97a45",
  homeColor: "#e04f39",
  awayColor: "#1f78c8",
  captainColor: "#f0a336",
  homeFormation: "",
  awayFormation: "",
  players: [], // Array berisi object pemain: { id, team, isCaptain, role, number, name, x, y }
  ball: { x: 525, y: 340 },
  cones: [], // Siap untuk Sprint 3
  notes: [], // Siap untuk Sprint 3
  arrows: [], // Siap untuk Sprint 4
  links: [],
  selected: null,
  nextId: 1,
};

let dragInfo = null;
let warningTimer = null;

const ARROW_TOOLS = [
  "arrow-straight",
  "arrow-run",
  "arrow-pass",
  "arrow-press",
  "line"
];
let drawInfo = null;
let linkStartId = null;     // Menyimpan pemain ke-1 saat pakai tool Link Teammates
let pathStartId = null;     // Menyimpan pemain awal saat pakai tool Passing Path
let highlightedPath = [];   // Menyimpan hasil jalur terpendek BFS: [id1, id2, id3]
// History Undo / Redo (maksimal 60 state)
const MAX_HISTORY = 60;
let history = [];
let historyIndex = -1;

// Pan & Zoom state
const view = { x: 0, y: 0, w: 1050, h: 680, zoom: 1 };
let isSpaceDown = false;
let panInfo = null;

const btnTheme = document.getElementById("btn-theme");
const toolButtons = document.querySelectorAll(".tool-btn[data-tool]");
const statusBar = document.getElementById("status-bar");

const homeSelect = document.getElementById("home-formation");
const awaySelect = document.getElementById("away-formation");

const courtBg = document.getElementById("court-bg");
const courtSvg = document.getElementById("court-svg");
const selectionPanel = document.getElementById("selection-panel");
const layerMarkers = document.getElementById("layer-markers");
const layerArrows = document.getElementById("layer-arrows");
const layerLinks = document.getElementById("layer-links");
const layerPreview = document.getElementById("layer-preview");

const courtColorPicker = document.getElementById("court-color-picker");
const rosterTabs = document.querySelectorAll(".tab-btn[data-tab]");
const rosterList = document.getElementById("roster-list");

const statHome = document.getElementById("stat-home");
const statAway = document.getElementById("stat-away");
const statArrows = document.getElementById("stat-arrows");
const statCones = document.getElementById("stat-cones");
const btnClear = document.getElementById("btn-clear");
const btnUndo = document.getElementById("btn-undo");
const btnRedo = document.getElementById("btn-redo");
const btnExportSvg = document.getElementById("btn-export-svg");
const btnExportPng = document.getElementById("btn-export-png");

const btnZoomIn = document.getElementById("btn-zoom-in");
const btnZoomOut = document.getElementById("btn-zoom-out");
const btnZoomReset = document.getElementById("btn-zoom-reset");
const btnZoomInTool = document.getElementById("btn-zoom-in-tool");
const btnZoomOutTool = document.getElementById("btn-zoom-out-tool");

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);

  Object.entries(attrs).forEach(([key, value]) => {
    el.setAttribute(key, value);
  });
  return el;
}

function setStatus(message) {
  statusBar.textContent = message;
}

// tampilkan peringatan singkat di footer, lalu kembalikan teks tool aktif
function showWarning(msg) {
  setStatus(msg);
  clearTimeout(warningTimer);
  warningTimer = setTimeout(() => {
    setStatus(
      state.activeTool
        ? TOOL_LABELS[state.activeTool]
        : "Tool: none — pick a tool to begin"
    );
  }, 1800);
}

// terjemahkan koordinat mouse (layar) ke koordinat SVG (0..1050, 0..680)
function getSvgPoint(evt) {
  const pt = courtSvg.createSVGPoint();
  pt.x = evt.clientX;
  pt.y = evt.clientY;
  return pt.matrixTransform(courtSvg.getScreenCTM().inverse());
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function render() {
  courtBg.setAttribute("fill", state.courtColor);
  courtColorPicker.value = state.courtColor;

  renderArrows();
  renderLinks();
  renderMarkers();

  renderRoster();

  renderSelection();

  renderStats();
}

function buildArrowElement(arrow, isPreview = false) {
  const { type, x1, y1, x2, y2 } = arrow;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;

  // vektor tegak lurus (normal) untuk membuat lengkungan & zigzag
  const nx = -dy / len;
  const ny = dx / len;

  const g = createSvgEl("g", {
    class: isPreview ? "arrow-preview" : "arrow-group",
    "data-id": arrow.id || "",
    opacity: isPreview ? "0.75" : "1",
  });

  // tentukan bentuk path `d` sesuai jenis panah
  let d = `M ${x1} ${y1} L ${x2} ${y2}`;

  if (type === "arrow-run") {
    // kurva melengkung
    const curveOffset = Math.min(80, len * 0.24);
    const cx = (x1 + x2) / 2 + nx * curveOffset;
    const cy = (y1 + y2) / 2 + ny * curveOffset;
    d = `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;
  } else if (type === "arrow-press") {
    // Garis zigzag untuk pressing
    const steps = Math.max(4, Math.floor(len / 14));
    const amp = 7;
    const points = [`M ${x1} ${y1}`];
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const side = i % 2 === 0 ? 1 : -1;
      const px = x1 + dx * t + nx * amp * side;
      const py = y1 + dy * t + ny * amp * side;
      points.push(`L ${px.toFixed(1)} ${py.toFixed(1)}`);
    }
    points.push(`L ${x2} ${y2}`);
    d = points.join(" ");
  }

  if (!isPreview) {
    g.appendChild(
      createSvgEl("path", {
        d,
        fill: "none",
        stroke: "transparent",
        "stroke-width": 18,
        style: "cursor: pointer",
      })
    );
  }

  const isRun = type === "arrow-run";
  const strokeColor = isRun ? "#f0a336" : "#ffffff";
  const attrs = {
    d,
    fill: "none",
    stroke: strokeColor,
    "stroke-width": 2.8,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "pointer-events": "none",
  };

  if (type === "arrow-pass") {
    attrs["stroke-dasharray"] = "9 6";
  }

  if (type !== "line") {
    attrs["marker-end"] = isRun ? "url(#arrowhead-amber)" : "url(#arrowhead-white)";
  }
  
  g.appendChild(createSvgEl("path", attrs));
  return g;
}

function renderArrows() {
  layerArrows.innerHTML = "";
  state.arrows.forEach((arrow) => {
    layerArrows.appendChild(buildArrowElement(arrow, false));
  });
}

// Gambar semua Link Teammates + highlight hasil jalur terpendek BFS
function renderLinks() {
  layerLinks.innerHTML = "";

  // 1. Gambar semua panah Link Teammates (putus-putus putih)
  state.links.forEach((link) => {
    const p1 = state.players.find((p) => p.id === link.fromId);
    const p2 = state.players.find((p) => p.id === link.toId);
    if (!p1 || !p2) return;

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    // Pendekkan 22px di kedua ujung supaya panah berhenti rapi di tepi lingkaran pemain
    const pad = Math.min(22, len / 3);
    const x1 = p1.x + (dx / len) * pad;
    const y1 = p1.y + (dy / len) * pad;
    const x2 = p2.x - (dx / len) * pad;
    const y2 = p2.y - (dy / len) * pad;

    const g = createSvgEl("g", {
      class: "link-group",
      "data-id": link.id,
    });

    // Hitbox transparan lebar supaya gampang dihapus Eraser
    g.appendChild(
      createSvgEl("line", {
        x1,
        y1,
        x2,
        y2,
        stroke: "transparent",
        "stroke-width": 18,
        style: "cursor: pointer",
      })
    );

    g.appendChild(
      createSvgEl("line", {
        x1,
        y1,
        x2,
        y2,
        stroke: "rgba(255, 255, 255, 0.78)",
        "stroke-width": 2.4,
        "stroke-dasharray": "7 5",
        "marker-end": "url(#arrowhead-white)",
        "pointer-events": "none",
      })
    );

    layerLinks.appendChild(g);
  });

  // 2. Jika ada hasil Passing Path (BFS), gambar sorotan panah kuning menyala di atasnya!
  for (let i = 0; i < highlightedPath.length - 1; i++) {
    const p1 = state.players.find((p) => p.id === highlightedPath[i]);
    const p2 = state.players.find((p) => p.id === highlightedPath[i + 1]);
    if (!p1 || !p2) continue;

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const pad = Math.min(22, len / 3);

    layerLinks.appendChild(
      createSvgEl("line", {
        x1: p1.x + (dx / len) * pad,
        y1: p1.y + (dy / len) * pad,
        x2: p2.x - (dx / len) * pad,
        y2: p2.y - (dy / len) * pad,
        stroke: "#f0a336",
        "stroke-width": 4.2,
        "stroke-linecap": "round",
        "marker-end": "url(#arrowhead-amber)",
        "pointer-events": "none",
      })
    );
  }
}

// Algoritma Breadth-First Search (BFS) untuk mencari jalur umpan terpendek
function findShortestPathBFS(startId, targetId) {
  if (startId === targetId) return [startId];

  // 1. Bangun peta tetangga (adjacency list) dari semua Link Teammates
  const graph = {};
  state.links.forEach((link) => {
    if (!graph[link.fromId]) graph[link.fromId] = [];
    if (!graph[link.toId]) graph[link.toId] = [];
    graph[link.fromId].push(link.toId);
    graph[link.toId].push(link.fromId);
  });

  // 2. Siapkan antrean (queue), daftar sudah dikunjungi (visited), dan jejak asal (parent)
  const queue = [startId];
  const visited = new Set([startId]);
  const parent = {};

  while (queue.length > 0) {
    const current = queue.shift(); // Ambil pemain terdepan di antrean
    const neighbors = graph[current] || [];

    for (const next of neighbors) {
      if (visited.has(next)) continue;
      visited.add(next);
      parent[next] = current;

      // Ketemu target! Lacak balik rute dari target ke start
      if (next === targetId) {
        const path = [targetId];
        let step = targetId;
        while (step !== startId) {
          step = parent[step];
          path.unshift(step);
        }
        return path;
      }

      queue.push(next);
    }
  }

  return []; // Tidak ada jalur yang menghubungkan kedua pemain
}

function renderMarkers() {
  layerMarkers.innerHTML = "";

  state.players.forEach((player) => {
    const g = createSvgEl("g", {
      class: "marker-group",
      "data-type": "player",
      "data-id": player.id,
      transform: `translate(${player.x}, ${player.y})`,
    });

    let fillColor = player.team === "home" ? state.homeColor : state.awayColor;
    if (player.isCaptain) {
      fillColor = state.captainColor;
    }

    if (player.isCaptain) {
      g.appendChild(
        createSvgEl("rect", {
          x: -16,
          y: -16,
          width: 32,
          height: 32,
          rx: 7,
          fill: fillColor,
          stroke: "#ffffff",
          "stroke-width": 2.2,
        }),
      );
    } else {
      g.appendChild(
        createSvgEl("circle", {
          cx: 0,
          cy: 0,
          r: 17,
          fill: fillColor,
          stroke: "#ffffff",
          "stroke-width": 2.2,
        }),
      );
    }

    // nomor punggung di tengah marker
    const numText = createSvgEl("text", {
      x: 0,
      y: 5,
      "text-anchor": "middle",
      fill: "#ffffff",
      "font-size": "13",
      "font-weight": "700",
      "pointer-events": "none",
    });
    numText.textContent = player.number;
    g.appendChild(numText);

    // nama pemain di bawah maker
    if (player.name.trim() !== "") {
      const nameText = createSvgEl("text", {
        x: 0,
        y: 31,
        "text-anchor": "middle",
        fill: "#ffffff",
        "font-size": "11",
        "font-weight": "600",
        "pointer-events": "none",
      });
      nameText.textContent = player.name;
      g.appendChild(nameText);
    }

    const isSelected = 
      state.selected &&
      state.selected.type === "player" &&
      state.selected.id === player.id;
    if (isSelected) {
      g.appendChild(
        createSvgEl("circle", {
          cx: 0,
          cy: 0,
          r: 23,
          fill: "none",
          stroke: "#f0a336",
          "stroke-width": 2,
          "stroke-dasharray": "4 3",
        })
      );
    }

    layerMarkers.appendChild(g);
  });

  //  gambar bola basket
  if (state.ball) {
    const ballG = createSvgEl("g", {
      class: "marker-group",
      "data-type": "ball",
      "data-id": "ball",
      transform: `translate(${state.ball.x}, ${state.ball.y})`,
    });

    ballG.appendChild(
      createSvgEl("circle", {
        cx: 0,
        cy: 0,
        r: 11,
        fill: "#ea580c",
        stroke: "#1e1b18",
        "stroke-width": 1.6,
      }),
    );
    ballG.appendChild(
      createSvgEl("path", {
        d: "M -11 0 H 11 M 0 -11 V 11 M -7 -8 Q 0 0 -7 8 M 7 -8 Q 0 0 7 8",
        fill: "none",
        stroke: "#1e1b18",
        "stroke-width": 1.2,
      }),
    );

    if (state.selected && state.selected.type === "ball") {
      ballG.appendChild(
        createSvgEl("circle", {
          cx: 0,
          cy: 0,
          r: 16,
          fill: "none",
          stroke: "#f0a336",
          "stroke-width": 2,
          "stroke-dasharray": "4 3",
        }),
      );
    }

    layerMarkers.appendChild(ballG);
  }

  state.cones.forEach((cone) => {
    const g = createSvgEl("g", {
      class: "marker-group", 
      "data-type": "cone",
      "data-id": cone.id,
      transform: `translate(${cone.x}, ${cone.y})`,
    });

    const isSelected = state.selected && state.selected.type === "cone" && state.selected.id === cone.id;

    if (isSelected) {
      g.appendChild(
        createSvgEl("circle", {
          cx: 0,
          cy: 0,
          r: 18,
          fill: "none",
          stroke: "#f0a336",
          "stroke-width": 2,
          "stroke-dasharray": "4 3",
        })
      );
    }

    // bentuk kerucut latihan (segitiga orange + alas + garis putih)
    g.appendChild(
      createSvgEl("polygon", {
        points: "0,-12 9,8 -9,8",
        fill: "#f97316",
        stroke: "#ffffff",
        "stroke-width": 1.6,
        "stroke-linejoin": "round",
      })
    );
    g.appendChild(
      createSvgEl("line", {
        x1: -11,
        y1: 9,
        x2: 11,
        y2: 9,
        stroke: "#ffffff",
        "stroke-width": 2.2,
        "stroke-linecap": "round",
      })
    );

    layerMarkers.appendChild(g);
  });

  // gambar semua note (kotak teks taktik)
  state.notes.forEach((note) => {
    const g = createSvgEl("g", {
      class: "marker-group",
      "data-type": "note",
      "data-id": note.id,
      transform: `translate(${note.x}, ${note.y})`,
    });

    const isSelected =
      state.selected &&
      state.selected.type === "note" &&
      state.selected.id === note.id;

    const label = note.text || "Note";
    const boxW = Math.max(76, label.length * 7.2 + 24);

    g.appendChild(
      createSvgEl("rect", {
        x: -boxW / 2,
        y: -14,
        width: boxW,
        height: 28,
        rx: 6,
        fill: "rgba(18, 21, 26, 0.88)",
        stroke: isSelected ? "#f0a336" : "#94a3b8",
        "stroke-width": isSelected ? 2.2 : 1.3,
      })
    );

    const txt = createSvgEl("text", {
      x: 0,
      y: 4,
      "text-anchor": "middle",
      fill: "#ffffff",
      "font-size": "12",
      "font-weight": "600",
      "pointer-events": "none",
    });
    txt.textContent = label;
    g.appendChild(txt);

    layerMarkers.appendChild(g);
  })
}

function renderRoster() {
  const teamPlayers = state.players.filter(
    (p) => p.team === state.activeRosterTab,
  );

  rosterList.innerHTML = "";

  if (teamPlayers.length === 0) {
    rosterList.innerHTML =
      '<p class="muted-text">No Players yet, Pick a formation above.</p>';
    return;
  }

  teamPlayers.forEach((player) => {
    const row = document.createElement("div");
    row.className = "roster-row";

    // input no punggung
    const numInput = document.createElement("input");
    numInput.type = "text";
    numInput.className = "roster-num";
    numInput.maxLength = 2;
    numInput.value = player.number;
    numInput.addEventListener("input", (e) => {
      player.number = e.target.value;
      renderMarkers();
    });
    numInput.addEventListener("change", () => saveHistory());

    // input nama pemain
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.placeholder = "Player name";
    nameInput.value = player.name;
    nameInput.addEventListener("input", (e) => {
      player.name = e.target.value;
      renderMarkers();
    });
    nameInput.addEventListener("change", () => saveHistory());

    // Label posisi (PG, SG, SF, PF, C)
    const tag = document.createElement("span");
    tag.className = "role-tag";
    tag.textContent = player.role;

    row.appendChild(numInput);
    row.appendChild(nameInput);
    row.appendChild(tag);
    rosterList.appendChild(row);
  });
}

function renderStats() {
  const homeCount = state.players.filter((p) => p.team === "home").length;
  const awayCount = state.players.filter((p) => p.team === "away").length;

  statHome.textContent = homeCount;
  statAway.textContent = awayCount;
  statArrows.textContent = state.arrows.length + state.links.length;
  statCones.textContent = state.cones.length;
}

function applyFormation(team, formationKey) {
  // simpan pilihan formasi
  if (team === "home") state.homeFormation = formationKey;
  else state.awayFormation = formationKey;

  //Hapus pemain lama dari tim tersebut saja (tim lawan tetap aman!)
  state.players = state.players.filter((p) => p.team !== team);
  state.links = state.links.filter((l) => l.team !== team);
  highlightedPath = [];

  // jika memilih "chose formation" (kosong) langsung render
  if (!formationKey || !FORMATIONS[formationKey]) {
    saveHistory();
    render();
    return;
  }

  // buat 5 pemain baru dari daftar koordinat formasi
  const positions = FORMATIONS[formationKey];
  positions.forEach((pos, index) => {
    const xPos = team === "home" ? pos.x : 1050 - pos.x;
    state.players.push({
      id: `${team}-${index + 1}`,
      team: team,
      isCaptain: index === 0,
      role: pos.role,
      number: String(index + 1),
      name: "",
      x: xPos,
      y: pos.y,
    });
  });

  saveHistory();
  render();
}

homeSelect.addEventListener("change", (e) => {
  applyFormation("home", e.target.value);
});

awaySelect.addEventListener("change", (e) => {
  applyFormation("away", e.target.value);
});

//Event: Pilih tool di toolbar kiri (hanya 1 aktif, klik lagi = mati)
toolButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    linkStartId = null;
    pathStartId = null;
    const clickedTool = btn.dataset.tool;

    if (state.activeTool === clickedTool) {
      state.activeTool = null;
      btn.classList.remove("active");
      setStatus("Tool: none - pick a tool to begin");
    } else {
      toolButtons.forEach((b) => b.classList.remove("active"));
      state.activeTool = clickedTool;
      btn.classList.add("active");
      setStatus(TOOL_LABELS[clickedTool] || "Tool active");
    }
  });
});

function setupSwatches(containerId, onPick) {
  const container = document.getElementById(containerId);
  const buttons = container.querySelectorAll(".swatch");

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      buttons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      onPick(btn.dataset.color);
      saveHistory();
      render();
    });
  });
}

setupSwatches("court-swatches", (color) => (state.courtColor = color));
setupSwatches("home-swatches", (color) => (state.homeColor = color));
setupSwatches("away-swatches", (color) => (state.awayColor = color));
setupSwatches("captain-swatches", (color) => (state.captainColor = color));

// event: color picker bebas untuk lapangan
courtColorPicker.addEventListener("input", (e) => {
  state.courtColor = e.target.value;
  document
    .querySelectorAll("#court-swatches .swatch")
    .forEach((b) => b.classList.remove("active"));
  render();
});
courtColorPicker.addEventListener("change", () => saveHistory());

rosterTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    rosterTabs.forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    state.activeRosterTab = tab.dataset.tab;
    renderRoster();
  });
});

btnTheme.addEventListener("click", () => {
  document.body.classList.toggle("light-theme");
});

function findMarker(type, id) {
  if (type === "player") return state.players.find((p) => p.id === id);
  if (type === "cone") return state.cones.find((c) => c.id === id);
  if (type === "note") return state.notes.find((n) => n.id === id);
  if (type === "ball") return state.ball;
  return null;
}

function removeMarker(type, id) {
  if (type === "player") {
    state.players = state.players.filter((p) => p.id !== id);
    state.links = state.links.filter((l) => l.fromId !== id && l.toId !== id);
  highlightedPath = [];
  } else if (type === "cone") {
    state.cones = state.cones.filter((c) => c.id !== id);
  } else if (type === "note") {
    state.notes = state.notes.filter((n) => n.id !== id);
  } else if (type === "ball") {
    state.ball = null;
  }

  if (
    state.selected && 
    state.selected.type === type && 
    state.selected.id === id
  ) {
    state.selected = null;
  }

  saveHistory();
  render();
}

function renderSelection() {
  selectionPanel.innerHTML = "";
  
  if (!state.selected) {
    state.selected = null;
    selectionPanel.innerHTML = 
      '<p class="muted-text">Nothing selected. Click a marker on the court.</p>';
    return;
  }

  const { type, id } = state.selected;
  const item = findMarker(type, id);
  if (!item) {
    state.selected = null;
    selectionPanel.innerHTML = 
      '<p class="muted-text">Nothing selected. Click a marker on the court.</p>';
    return;
  }

  const form = document.createElement("div");
  form.className = "selection-form";

  if (type === "player") {
    const numField = document.createElement("div");
    numField.className = "selection-field";
    const numLabel = document.createElement("label");
    numLabel.textContent = "JERSEY NUMBER";
    const numInput = document.createElement("input");
    numInput.type = "text";
    numInput.maxLength = 2;
    numInput.value = item.number;
    numInput.addEventListener("input", (e) => {
      item.number = e.target.value;
      renderMarkers();
      renderRoster();
    });
    numInput.addEventListener("change", () => saveHistory());
    numField.appendChild(numLabel);
    numField.appendChild(numInput);
    form.appendChild(numField);

    // field player name
    const nameField = document.createElement("div");
    nameField.className = "selection-field";
    const nameLabel = document.createElement("label");
    nameLabel.textContent = "PLAYER NAME";
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.placeholder = "e.g. Curry";
    nameInput.value = item.name;
    nameInput.addEventListener("input", (e) => {
      item.name = e.target.value;
      renderMarkers();
      renderRoster();
    });
    nameInput.addEventListener("change", () => saveHistory());
    nameField.appendChild(nameLabel);
    nameField.appendChild(nameInput);
    form.appendChild(nameField);
  } else if (type === "note") {
    // field label text
    const noteField = document.createElement("div");
    noteField.className = "selection-field";
    const noteLabel = document.createElement("label");
    noteLabel.textContent = "LABEL TEXT";
    const noteInput = document.createElement("input");
    noteInput.type = "text";
    noteInput.value = item.text;
    noteInput.addEventListener("input", (e) => {
      item.text = e.target.value;
      renderMarkers();
    });
    noteInput.addEventListener("change", () => saveHistory());
    noteField.appendChild(noteLabel);
    noteField.appendChild(noteInput);
    form.appendChild(noteField);
  } else {
    const info = document.createElement("p");
    info.className = "muted-text";
    info.textContent = `Selected: ${type.toUpperCase()}`;
    form.appendChild(info);
  }

  // tombol remove marker (ada untuk semua jenis marker)
  const removeBtn = document.createElement("button");
  removeBtn.className = "danger-btn";
  removeBtn.textContent = "Remove marker"
  removeBtn.addEventListener("click", () => removeMarker(type, id));
  form.appendChild(removeBtn);

  selectionPanel.appendChild(form);
}

courtSvg.addEventListener("mousedown", (e) => {
  if (isSpaceDown) {
    e.preventDefault();
    panInfo = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewX: view.x,
      startViewY: view.y,
    };
    courtSvg.style.cursor = "grabbing";
    return;
  }
  const pt = getSvgPoint(e);
  const markerEl = e.target.closest(".marker-group");

  if (state.activeTool === "move") {
    if (markerEl) {
      const type = markerEl.dataset.type;
      const id = markerEl.dataset.id;
      const item = findMarker(type, id);
      if (!item) return;

      state.selected = { type, id };
      dragInfo = {
        item,
        offsetX: item.x - pt.x,
        offsetY: item.y - pt.y,
        moved: false,
      };
      renderMarkers();
      renderSelection();
    } else {
      state.selected = null;
      renderMarkers();
      renderSelection();
    }
    return;
  }

  if (state.activeTool === "cone") {
    state.cones.push({
      id: `cone-${state.nextId++}`,
      x: clamp(pt.x, 20, 1030),
      y: clamp(pt.y, 20, 660),
    });
    saveHistory();
    render();
    return;
  }

  if (state.activeTool === "note") {
    const newId = `note-${state.nextId++}`;
    state.notes.push({
      id: newId,
      x: clamp(pt.x, 45, 1005),
      y: clamp(pt.y, 25, 655),
      text: "Note",
    });
    state.selected = { type: "note", id: newId };
    saveHistory();
    render();
    return;
  }

  if (ARROW_TOOLS.includes(state.activeTool)) {
    drawInfo = {
      type: state.activeTool,
      x1: pt.x,
      y1: pt.y,
      x2: pt.x,
      y2: pt.y,
    };
    return;
  }

  // 3C. TOOL LINK TEAMMATES: klik 2 pemain 1 tim untuk menghubungkan
  if (state.activeTool === "link") {
    if (!markerEl || markerEl.dataset.type !== "player") return;
    const clickedId = markerEl.dataset.id;

    if (!linkStartId) {
      linkStartId = clickedId;
      setStatus("Link Teammates: pick another player on the same team");
      return;
    }

    if (linkStartId === clickedId) {
      linkStartId = null;
      setStatus(TOOL_LABELS.link);
      return;
    }

    const p1 = findMarker("player", linkStartId);
    const p2 = findMarker("player", clickedId);
    if (!p1 || !p2 || p1.team !== p2.team) {
      linkStartId = null;
      showWarning("Pick two players on the same team");
      return;
    }

    // Cegah link ganda antar 2 pemain yang sama
    const exists = state.links.some(
      (l) =>
        (l.fromId === p1.id && l.toId === p2.id) ||
        (l.fromId === p2.id && l.toId === p1.id)
    );
    if (!exists) {
      state.links.push({
        id: `link-${state.nextId++}`,
        team: p1.team,
        fromId: p1.id,
        toId: p2.id,
      });
    }

    linkStartId = null;
    setStatus(TOOL_LABELS.link);
    saveHistory();
    render();
    return;
  }

  // 3D. TOOL PASSING PATH (BFS): klik pemain awal lalu target
  if (state.activeTool === "path") {
    if (!markerEl || markerEl.dataset.type !== "player") return;
    const clickedId = markerEl.dataset.id;

    if (!pathStartId) {
      pathStartId = clickedId;
      highlightedPath = [];
      renderLinks();
      setStatus("Passing Path: pick the target player");
      return;
    }

    const path = findShortestPathBFS(pathStartId, clickedId);
    pathStartId = null;

    if (path.length >= 2) {
      highlightedPath = path;
      renderLinks();
      setStatus(`Shortest path: ${path.length - 1} passes (BFS)`);
    } else {
      highlightedPath = [];
      renderLinks();
      showWarning("No passing path found between these players");
    }
    return;
  }

  // 4. TOOL ERASER: hapus cone & note, tapi LINDUNGI player!
  if (state.activeTool === "eraser") {
    if (markerEl) {
      const type = markerEl.dataset.type;
      const id = markerEl.dataset.id;

      if (type === "player") {
        showWarning("Players cannot be erased");
        return;
      }
      if (type === "cone" || type === "note") {
        removeMarker(type, id);
        return;
      }
    }

    const arrowEl = e.target.closest(".arrow-group");
    if (arrowEl) {
      const arrowId = arrowEl.dataset.id;
      state.arrows = state.arrows.filter((a) => a.id !== arrowId);
      saveHistory();
      render();
      return;
    }

    const linkEl = e.target.closest(".link-group");
    if (linkEl) {
      const linkId = linkEl.dataset.id;
      state.links = state.links.filter((l) => l.id !== linkId);
      highlightedPath = [];
      saveHistory();
      render();
    }
  }
});

window.addEventListener("mousemove", (e) => {
  if (panInfo) {
    const rect = courtSvg.getBoundingClientRect();
    const dx = (e.clientX - panInfo.startClientX) * (view.w / rect.width);
    const dy = (e.clientY - panInfo.startClientY) * (view.h / rect.height);
    view.x = clamp(panInfo.startViewX - dx, 0, 1050 - view.w);
    view.y = clamp(panInfo.startViewY - dy, 0, 680 - view.h);
    updateViewBox();
    return;
  }

  if (dragInfo) {
    const pt = getSvgPoint(e);
    dragInfo.item.x = clamp(pt.x + dragInfo.offsetX, 20, 1030);
    dragInfo.item.y = clamp(pt.y + dragInfo.offsetY, 20, 660);
    dragInfo.moved = true;
    renderLinks();
    renderMarkers();
    return;
  }

  if (drawInfo) {
    const pt = getSvgPoint(e);
    drawInfo.x2 = clamp(pt.x, 10, 1040);
    drawInfo.y2 = clamp(pt.y, 10, 670);
    layerPreview.innerHTML = "";
    layerPreview.appendChild(buildArrowElement(drawInfo, true));
  }
});

window.addEventListener("mouseup", () => {
  if (panInfo) {
    panInfo = null;
    courtSvg.style.cursor = isSpaceDown ? "grab" : "";
  }

  if (dragInfo && dragInfo.moved) {
    saveHistory();
  }
  dragInfo = null;

  if (drawInfo) {
    layerPreview.innerHTML = "";
    const dist = Math.hypot(
      drawInfo.x2 - drawInfo.x1,
      drawInfo.y2 - drawInfo.y1
    );
    // untuk drag yang terlalu pendek
    if (dist >= 18) {
      state.arrows.push({
        id: `arrow-${state.nextId++}`,
        ...drawInfo,
      });
      saveHistory();
      render();
    }
    drawInfo = null;
  }
});

// Event Keyboard: Delete / Backspace untuk hapus marker terpilih
window.addEventListener("keydown", (e) => {
  const tag = document.activeElement.tagName;
  const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

  // Shortcut Undo & Redo
  if ((e.ctrlKey || e.metaKey) && !isTyping) {
    const key = e.key.toLowerCase();
    if (key === "z" && !e.shiftKey) {
      e.preventDefault();
      undo();
      return;
    }
    if (key === "y" || (key === "z" && e.shiftKey)) {
      e.preventDefault();
      redo();
      return;
    }
  }

  if (isTyping) return;

  // Tahan Space untuk mode Panning
  if (e.code === "Space") {
    e.preventDefault();
    if (!isSpaceDown) {
      isSpaceDown = true;
      courtSvg.style.cursor = "grab";
    }
    return;
  }

  // Delete / Backspace untuk hapus marker terpilih
  if (e.key === "Delete" || e.key === "Backspace") {
    if (state.selected) {
      e.preventDefault();
      removeMarker(state.selected.type, state.selected.id);
    }
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "Space") {
    isSpaceDown = false;
    panInfo = null;
    courtSvg.style.cursor = "";
  }
});

// 8. UNDO / REDO (60 STATE) & CLEAR BOARD
function createSnapshot() {
  return JSON.stringify({
    courtColor: state.courtColor,
    homeColor: state.homeColor,
    awayColor: state.awayColor,
    captainColor: state.captainColor,
    homeFormation: state.homeFormation,
    awayFormation: state.awayFormation,
    players: state.players,
    ball: state.ball,
    cones: state.cones,
    notes: state.notes,
    arrows: state.arrows,
    links: state.links,
    nextId: state.nextId,
  });
}

function saveHistory() {
  const snap = createSnapshot();
  // Jangan simpan jika identik dengan kondisi terakhir
  if (history[historyIndex] === snap) return;

  // Jika sedang di tengah riwayat (habis Undo), buang masa depan yang lama
  history = history.slice(0, historyIndex + 1);
  history.push(snap);

  if (history.length > MAX_HISTORY) {
    history.shift();
  }
  historyIndex = history.length - 1;
}

function syncSwatches(containerId, activeColor) {
  document.querySelectorAll(`#${containerId} .swatch`).forEach((btn) => {
    btn.classList.toggle(
      "active",
      btn.dataset.color.toLowerCase() === activeColor.toLowerCase()
    );
  });
}

function restoreSnapshot(snapStr) {
  const data = JSON.parse(snapStr);
  Object.assign(state, data);
  state.selected = null;
  highlightedPath = [];
  homeSelect.value = state.homeFormation;
  awaySelect.value = state.awayFormation;
  syncSwatches("court-swatches", state.courtColor);
  syncSwatches("home-swatches", state.homeColor);
  syncSwatches("away-swatches", state.awayColor);
  syncSwatches("captain-swatches", state.captainColor);
  render();
}

function undo() {
  if (historyIndex <= 0) return;
  historyIndex--;
  restoreSnapshot(history[historyIndex]);
}

function redo() {
  if (historyIndex >= history.length - 1) return;
  historyIndex++;
  restoreSnapshot(history[historyIndex]);
}

btnUndo.addEventListener("click", undo);
btnRedo.addEventListener("click", redo);

btnClear.addEventListener("click", () => {
  state.homeFormation = "";
  state.awayFormation = "";
  state.players = [];
  state.ball = { x: 525, y: 340 };
  state.cones = [];
  state.notes = [];
  state.arrows = [];
  state.links = [];
  state.selected = null;
  highlightedPath = [];
  homeSelect.value = "";
  awaySelect.value = "";
  saveHistory();
  render();
});

// 9. PAN & ZOOM (VIEWBOX SVG)
function updateViewBox() {
  courtSvg.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);
}

function setZoom(newZoom) {
  const z = clamp(newZoom, 1, 3);
  const cx = view.x + view.w / 2;
  const cy = view.y + view.h / 2;

  view.zoom = z;
  view.w = 1050 / z;
  view.h = 680 / z;
  view.x = clamp(cx - view.w / 2, 0, 1050 - view.w);
  view.y = clamp(cy - view.h / 2, 0, 680 - view.h);
  updateViewBox();
}

function resetZoom() {
  view.x = 0;
  view.y = 0;
  view.w = 1050;
  view.h = 680;
  view.zoom = 1;
  updateViewBox();
}

btnZoomIn.addEventListener("click", () => setZoom(view.zoom + 0.25));
btnZoomOut.addEventListener("click", () => setZoom(view.zoom - 0.25));
btnZoomReset.addEventListener("click", resetZoom);
btnZoomInTool.addEventListener("click", () => setZoom(view.zoom + 0.25));
btnZoomOutTool.addEventListener("click", () => setZoom(view.zoom - 0.25));

// 10. EXPORT SVG & EXPORT PNG (2100 x 1360)
function buildExportSvgString() {
  const clone = courtSvg.cloneNode(true);
  clone.setAttribute("xmlns", SVG_NS);
  clone.setAttribute("viewBox", "0 0 1050 680");
  clone.setAttribute("width", "1050");
  clone.setAttribute("height", "680");
  clone.setAttribute("font-family", "Segoe UI, system-ui, sans-serif");

  // Pastikan preview drag tidak ikut terekspor
  const previewLayer = clone.querySelector("#layer-preview");
  if (previewLayer) previewLayer.innerHTML = "";

  return new XMLSerializer().serializeToString(clone);
}

function triggerDownload(url, filename) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

btnExportSvg.addEventListener("click", () => {
  const svgStr = buildExportSvgString();
  const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, "courtboard.svg");
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

btnExportPng.addEventListener("click", () => {
  const svgStr = buildExportSvgString();
  const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 2100;
    canvas.height = 1360;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, 2100, 1360);
    URL.revokeObjectURL(url);

    const pngUrl = canvas.toDataURL("image/png");
    triggerDownload(pngUrl, "courtboard.png");
  };
  img.src = url;
});

saveHistory();
render();
