// The phone: a small copy of the app, with three made-up people in a made-up town.
(() => {
  "use strict";
  const data = JSON.parse(document.getElementById("data").textContent);
  const words = data.text.demo;
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const [app, map, pins, panel, veil, caption] = ["app", "map", "pins", "panel", "veil", "caption"].map($);
  const town = map.querySelector("svg");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const WIDTH = 390, HEIGHT = 812, MINUTE = 60_000;

  const figureName = (id) => data.figures.find((figure) => figure.id === id).name;
  const clock = (date) => `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;
  const ago = (minutes) => new Date(Date.now() - minutes * MINUTE);
  const say = (text, values) => text.replace(/\{(\w+)\}/g, (_, name) => values[name]);

  const route = data.places.you;
  const people = {
    you: { name: words.you, figure: "dragon", at: route[route.length - 1], isMoving: false, time: new Date(), accuracy: 12, battery: 82, code: "7c1e09b4" },
    luca: { name: "Luca", figure: "archmage", at: data.places.luca, isMoving: false, time: ago(2), accuracy: 30, battery: 55, code: "a25425a2" },
    marco: { name: "Marco", figure: "knight", at: data.places.marco, isMoving: false, time: ago(6), accuracy: 18, battery: 71, code: "d90b3f6e" },
  };
  const state = { view: "list", who: null, note: "", pausedAt: null, isOwnerPaused: false };

  // Other scripts listen here: the encryption and the eye.
  const listeners = [];
  const tell = (what) => listeners.forEach((listener) => listener(what));

  // ---- Drawing

  const mini = (person, extra = "") => {
    const isLit = !(person === people.you && state.pausedAt);
    return `<svg class="mini${isLit ? "" : " is-unlit"} ${extra}" viewBox="0 0 86 94" aria-hidden="true"><path class="base-side" d="M15 81V86C15 95 71 95 71 86V81Z"/>`
      + `<ellipse class="base-top" cx="43" cy="81" rx="28" ry="7"/><use href="#fig-${person.figure}" width="86" height="94"/></svg>`;
  };
  const icon = (d, isSolid = false) => `<svg class="icon${isSolid ? " is-solid" : ""}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const icons = {
    eye: icon("M2.5 12C6 6.500 18 6.500 21.500 12C18 17.500 6 17.500 2.500 12ZM12 9.200a2.800 2.800 0 1 0 .01 0Z"),
    pause: icon("M8.500 5.500v13M15.500 5.500v13"),
    refresh: icon("M19 12a7 7 0 1 1-2.200-5.100M17 3.500v3.800h-3.800"),
    way: icon("M12 3L19 20.500L12 16.500L5 20.500Z", true),
    play: icon("M7 4.500L19.500 12L7 19.500Z", true),
  };
  const button = (what, label, style, mark = "") => `<button type="button" class="big ${style}" data-do="${what}">${mark}${label}</button>`;
  const isAway = (person) => person === people.you && state.pausedAt;
  const isNow = (person) => person.isMoving || Date.now() - person.time < MINUTE;
  const status = (person) => isAway(person)
    ? [words.paused, say(words.since, { time: clock(state.pausedAt) })]
    : [person.isMoving ? words.moving : words.still, isNow(person) ? words.now : clock(person.time)];

  const views = {
    list: () => Object.entries(people).map(([id, person]) => {
      const [doing, when] = status(person);
      return `<button type="button" class="person" data-who="${id}">${mini(person)}<span><b class="name">${person.name}</b><small>${doing}</small></span><time>${when}</time></button>`;
    }).join("") + `<div class="pair">${button("watchers", words.seeMe, "quiet wide", icons.eye)}${button("own-pause", words.ownPause, "main", icons.pause)}</div>`,

    person: () => {
      const person = people[state.who];
      const away = isAway(person);
      const line = away ? `${words.paused} ${say(words.since, { time: clock(state.pausedAt) })}`
        : person.isMoving ? words.movingNow : say(words.stillAt, { time: clock(person.time) });
      const facts = [[words.updated, clock(person.time)], [words.within, `${person.accuracy} m`], [words.battery, `${person.battery}%`], [words.code, person.code]];
      return `<div class="who">${mini(person)}<div><h2 class="name" tabindex="-1">${person.name}</h2><p>${line}</p></div></div>`
        + (away ? `<p class="note">${words.captionPaused}</p>` : `<dl>${facts.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join("")}</dl>`
          + `<p class="note" role="status">${state.note}</p>`
          + `<div class="pair">${button("refresh", words.refresh, "quiet", icons.refresh)}${button("directions", words.directions, "main", icons.way)}</div>`);
    },

    watchers: () => `<h2 class="name" tabindex="-1">${words.watchers}</h2><p>${words.watchersNote}</p>`
      + `<div class="faces">${Object.values(people).map((person) => `<span>${mini(person)}${person.name}</span>`).join("")}</div>`,

    ownPause: () => `<h2 class="name" tabindex="-1">${words.paused}</h2><p>${words.ownPaused} ${words.ownPausedNote}</p>${button("own-resume", words.ownResume, "lamp-button", icons.play)}`,
  };

  function draw() {
    panel.innerHTML = views[state.view]();
    $("back").hidden = state.view === "list" || state.view === "ownPause";
    veil.hidden = !state.isOwnerPaused;
    root.toggleAttribute("data-owner-paused", state.isOwnerPaused);
    pins.innerHTML = `<span class="pin pin-me" data-pin="me"><i></i><b>${words.me}</b></span>` + (state.isOwnerPaused ? "" : Object.entries(people)
      .filter(([, person]) => !isAway(person))
      .map(([id, person]) => `<button type="button" class="pin${id === state.who ? " is-chosen" : ""}" data-pin="${id}" data-who="${id}" tabindex="-1" aria-hidden="true">${mini(person)}<b>${person.name}</b></button>`).join(""));
    place();
  }

  function drawOutside() {
    const text = state.pausedAt ? words.captionPaused : say(words.caption, { figure: figureName(people.you.figure) });
    if (caption.textContent !== text) caption.textContent = text;
    for (const id of ["pause", "pause-too"]) $(id).textContent = state.pausedAt ? words.resume : words.pause;
    $("party").classList.toggle("is-paused", Boolean(state.pausedAt));
  }

  // ---- The camera: the point of the town in the middle, where the middle is on the phone, and the zoom

  let camera = null, move = null, walk = null, running = false;

  function goal() {
    const top = root.dataset.theme === "eye" ? 214 : 66;
    const bottom = HEIGHT - panel.offsetHeight;
    const middle = (top + bottom) / 2;
    if (state.view === "person" && !isAway(people[state.who])) {
      const [x, y] = people[state.who].at;
      return { x, y, middle: middle + 24, zoom: 1.75 };
    }
    const shown = [data.places.me, ...Object.values(people).filter((person) => !isAway(person)).map((person) => person.at)];
    const [xs, ys] = [0, 1].map((axis) => shown.map((point) => point[axis]));
    const [left, right, high, low] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const zoom = Math.min((WIDTH - 116) / (right - left), (bottom - top - 104) / (low - high), 1.3);
    return { x: (left + right) / 2, y: (high + low) / 2, middle: middle + 16, zoom: Math.max(0.62, zoom) };
  }

  const project = ([x, y]) => [(x - camera.x) * camera.zoom + WIDTH / 2, (y - camera.y) * camera.zoom + camera.middle];

  function place() {
    if (!camera) return;
    town.style.transform = `translate(${WIDTH / 2 - camera.x * camera.zoom}px, ${camera.middle - camera.y * camera.zoom}px) scale(${camera.zoom})`;
    for (const pin of pins.children) {
      const [x, y] = project(pin.dataset.pin === "me" ? data.places.me : people[pin.dataset.pin].at);
      pin.style.transform = `translate(${x}px, ${y}px)`;
      pin.style.zIndex = Math.round(y);
    }
  }

  const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

  function look() {
    const to = goal();
    if (calm.matches || !camera) { camera = to; move = null; place(); tell("camera"); return; }
    move = { from: { ...camera }, to, start: performance.now(), time: 750 };
    run();
  }

  function run() {
    if (running) return;
    running = true;
    app.classList.add("is-moving");
    requestAnimationFrame(frame);
  }

  function frame(now) {
    if (move) {
      const part = ease(Math.min(1, Math.max(0, (now - move.start) / move.time)));
      for (const key of Object.keys(camera)) camera[key] = move.from[key] + (move.to[key] - move.from[key]) * part;
      if (part === 1) move = null;
    }
    if (walk) {
      const part = Math.min(1, Math.max(0, (now - walk.start) / walk.time));
      people.you.at = along(walk.points, part);
      if (state.view === "person" && state.who === "you" && !move) [camera.x, camera.y] = people.you.at;
      if (part === 1) { walk = null; arrive(); }
    }
    place();
    if (move || walk) requestAnimationFrame(frame);
    else { running = false; app.classList.remove("is-moving"); }
  }

  /** The point after a part of the way, at a steady pace. */
  function along(points, part) {
    const lengths = points.slice(1).map((point, k) => Math.hypot(point[0] - points[k][0], point[1] - points[k][1]));
    let left = lengths.reduce((sum, length) => sum + length, 0) * part;
    for (const [k, length] of lengths.entries()) {
      if (left <= length) return points[k].map((value, axis) => value + (points[k + 1][axis] - value) * (left / length));
      left -= length;
    }
    return points[points.length - 1];
  }

  // ---- What you can do

  function show(view, who = null) {
    Object.assign(state, { view, who, note: "" });
    draw();
    look();
    tell("view");
  }

  let isAtEnd = true;
  function go() {
    if (state.pausedAt || walk) return;
    const points = isAtEnd ? [...route].reverse() : route;
    isAtEnd = !isAtEnd;
    people.you.battery = Math.max(20, people.you.battery - 1);
    people.you.accuracy = 8 + Math.floor(Math.random() * 14);
    if (calm.matches) { people.you.at = points[points.length - 1]; arrive(); return; }
    people.you.isMoving = true;
    walk = { points, start: performance.now(), time: 2200 };
    draw();
    run();
    tell("position");
  }
  function arrive() {
    Object.assign(people.you, { isMoving: false, time: new Date() });
    draw();
    look();
    tell("position");
  }

  function choose(figure) {
    people.you.figure = figure;
    draw();
    drawOutside();
    const pin = pins.querySelector('[data-pin="you"] .mini');
    if (pin && !calm.matches) pin.animate([{ transform: "translateY(-34px)" }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(.5,0,.9,.6)" });
    tell("figure");
  }

  function pause() {
    state.pausedAt = state.pausedAt ? null : new Date();
    walk = null;
    Object.assign(people.you, { isMoving: false, time: new Date() });
    draw();
    drawOutside();
    look();
    tell("pause");
  }

  function own(isPaused) {
    state.isOwnerPaused = isPaused;
    show(isPaused ? "ownPause" : "list");
  }

  function refresh() {
    const person = people[state.who];
    state.note = say(words.asked, { time: clock(new Date()) });
    draw();
    setTimeout(() => {
      person.time = new Date();
      state.note = "";
      if (state.view === "person" && people[state.who] === person) redrawKeepingFocus();
    }, 1800);
  }

  function redrawKeepingFocus() {
    const what = document.activeElement?.closest?.("#panel [data-do]")?.dataset.do;
    draw();
    if (what) panel.querySelector(`[data-do="${what}"]`)?.focus({ preventScroll: true });
  }

  const actions = {
    watchers: () => show("watchers"), "own-pause": () => own(true), "own-resume": () => own(false),
    refresh: () => { refresh(); panel.querySelector('[data-do="refresh"]').focus({ preventScroll: true }); },
    directions: () => { state.note = words.directionsNote; redrawKeepingFocus(); look(); },
  };

  app.addEventListener("click", (event) => {
    const target = event.target.closest("[data-who],[data-do]");
    if (!target) return;
    if (target.dataset.who) show("person", target.dataset.who);
    else actions[target.dataset.do]();
    // The button that was pressed is gone: whoever uses the keyboard goes on from the new title.
    if (!panel.contains(document.activeElement)) (panel.querySelector("h2") ?? panel.querySelector("button"))?.focus({ preventScroll: true });
  });

  function all() {
    if (state.isOwnerPaused) return;
    const from = state.who;
    const wasOpen = state.view !== "list";
    show("list");
    if (wasOpen) (panel.querySelector(`[data-who="${from}"]`) ?? panel.querySelector("button")).focus({ preventScroll: true });
  }
  $("back").addEventListener("click", all);
  $("everybody").addEventListener("click", all);
  $("pause").addEventListener("click", pause);
  $("pause-too").addEventListener("click", pause);
  $("party").addEventListener("change", (event) => choose(event.target.value));
  document.addEventListener("themechange", () => { if (camera) look(); });

  const tick = () => { $("clock").textContent = clock(new Date()); };
  tick();
  setInterval(tick, 10_000);

  // A browser may bring back the figure of the last visit.
  people.you.figure = $("party").querySelector("input:checked")?.value ?? "dragon";
  draw();
  drawOutside();
  look();

  // On a narrow screen the figures are in a row that scrolls: the chosen one is in sight from the start.
  const row = $("party").querySelector(".party-table"), chosen = $("party").querySelector(".fighter:has(:checked)");
  row.scrollLeft = chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2;

  // The only movement that starts by itself: you walk in, once, when the phone is in sight.
  if (!calm.matches && "IntersectionObserver" in window) {
    people.you.at = route[0];
    isAtEnd = false;
    draw();
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      seen.disconnect();
      setTimeout(go, 500);
    }, { threshold: 0.4 });
    seen.observe($("phone"));
  }

  window.lanternkin = {
    data, people, state, clock, go, figureName,
    isCalm: () => calm.matches,
    on: (listener) => listeners.push(listener),
    /** Where a person is in the window, or null when the map does not show them. */
    where(id) {
      const pin = pins.querySelector(`[data-pin="${id}"]`);
      if (!pin || !camera) return null;
      const box = app.getBoundingClientRect();
      const scale = box.width / WIDTH;
      const [x, y] = project(people[id].at);
      return [box.left + x * scale, box.top + (y - 26) * scale];
    },
    screen() {
      const box = app.getBoundingClientRect();
      return { left: box.left, top: box.top, scale: box.width / WIDTH };
    },
  };
})();
