import type { Walkway } from "../types";
import { bearing, haversine, turnAngle, type LatLng } from "./geo";

type GNode = LatLng & { walkway?: string };
type Edge = { to: number; w: number };
export type Graph = { nodes: GNode[]; adj: Edge[][] };

export type Step = {
  meters: number;
  turn?: string; // "left", "right", "sharp left", "sharp right"
  onto?: string; // walkway name after the turn
  arrive?: boolean;
};

export type Route = {
  coords: LatLng[];
  meters: number;
  steps: Step[];
  connected: boolean; // false = no walkway joins the two points (straight line shown)
  startGap: number; // metres from the start point to the nearest walkway
  endGap: number; // metres from the destination to the nearest walkway
};

// Walkway points closer than this (in metres) are treated as the same junction
const SNAP_M = 8;
// Turns smaller than this (degrees) are "keep going straight"
const TURN_MIN = 40;
// No "turn" instructions this close to the destination
const END_IGNORE_M = 15;

export function buildGraph(walkways: Walkway[]): Graph {
  const nodes: GNode[] = [];
  const adj: Edge[][] = [];

  const link = (a: number, b: number) => {
    const w = haversine(nodes[a], nodes[b]);
    adj[a].push({ to: b, w });
    adj[b].push({ to: a, w });
  };

  for (const walkway of walkways) {
    let prev = -1;
    for (const [lat, lng] of walkway.points) {
      nodes.push({ lat, lng, walkway: walkway.name });
      adj.push([]);
      const i = nodes.length - 1;
      if (prev >= 0) link(prev, i);
      prev = i;
    }
  }

  // Join junctions: points from different walkways that sit (almost) on top of each other
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (adj[i].some((e) => e.to === j)) continue;
      if (haversine(nodes[i], nodes[j]) <= SNAP_M) link(i, j);
    }
  }

  return { nodes, adj };
}

function nearestNode(g: Graph, p: LatLng): { index: number; dist: number } {
  let index = -1;
  let dist = Infinity;
  g.nodes.forEach((n, i) => {
    const d = haversine(n, p);
    if (d < dist) {
      dist = d;
      index = i;
    }
  });
  return { index, dist };
}

// Dijkstra's algorithm. Fine for a campus: a few hundred points at most.
function shortestPath(g: Graph, src: number, dst: number): number[] | null {
  const n = g.nodes.length;
  const dist: number[] = new Array(n).fill(Infinity);
  const prev: number[] = new Array(n).fill(-1);
  const done: boolean[] = new Array(n).fill(false);
  dist[src] = 0;

  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) {
      if (!done[i] && dist[i] < Infinity && (u === -1 || dist[i] < dist[u])) u = i;
    }
    if (u === -1 || u === dst) break;
    done[u] = true;
    for (const e of g.adj[u]) {
      const d = dist[u] + e.w;
      if (d < dist[e.to]) {
        dist[e.to] = d;
        prev[e.to] = u;
      }
    }
  }

  if (dist[dst] === Infinity) return null;
  const path: number[] = [];
  for (let c = dst; c !== -1; c = prev[c]) path.push(c);
  return path.reverse();
}

function buildSteps(coords: LatLng[], names: (string | undefined)[]): Step[] {
  const steps: Step[] = [];
  let total = 0;
  for (let i = 1; i < coords.length; i++) total += haversine(coords[i - 1], coords[i]);

  let run = 0;
  let covered = 0;
  for (let i = 1; i < coords.length; i++) {
    const hop = haversine(coords[i - 1], coords[i]);
    run += hop;
    covered += hop;
    if (i === coords.length - 1) break;
    const turn = turnAngle(bearing(coords[i - 1], coords[i]), bearing(coords[i], coords[i + 1]));
    const abs = Math.abs(turn);
    // Ignore bends in the last few metres (just the link from the path to the door)
    if (abs > TURN_MIN && total - covered > END_IGNORE_M) {
      steps.push({
        meters: run,
        turn: `${abs > 120 ? "sharp " : ""}${turn > 0 ? "right" : "left"}`,
        onto: names[i + 1],
      });
      run = 0;
    }
  }
  steps.push({ meters: run, arrive: true });
  return steps;
}

function straightLine(from: LatLng, to: LatLng, startGap = 0, endGap = 0): Route {
  const meters = haversine(from, to);
  return {
    coords: [from, to],
    meters,
    steps: [{ meters, arrive: true }],
    connected: false,
    startGap,
    endGap,
  };
}

export function findRoute(g: Graph, from: LatLng, to: LatLng): Route {
  if (g.nodes.length === 0) return straightLine(from, to);

  const a = nearestNode(g, from);
  const b = nearestNode(g, to);
  const path = shortestPath(g, a.index, b.index);
  if (!path) return straightLine(from, to, a.dist, b.dist);

  const coords: LatLng[] = [];
  const names: (string | undefined)[] = [];
  const push = (p: LatLng, name?: string) => {
    const last = coords[coords.length - 1];
    if (last && haversine(last, p) < 1.5) return; // skip near-duplicate points
    coords.push(p);
    names.push(name);
  };

  push({ lat: from.lat, lng: from.lng });
  for (const i of path) push(g.nodes[i], g.nodes[i].walkway);

  const last = coords[coords.length - 1];
  if (coords.length > 1 && haversine(last, to) < 1.5) {
    coords[coords.length - 1] = { lat: to.lat, lng: to.lng };
  } else {
    coords.push({ lat: to.lat, lng: to.lng });
    names.push(undefined);
  }

  let meters = 0;
  for (let i = 1; i < coords.length; i++) meters += haversine(coords[i - 1], coords[i]);

  return {
    coords,
    meters,
    steps: buildSteps(coords, names),
    connected: true,
    startGap: a.dist,
    endGap: b.dist,
  };
}