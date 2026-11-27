/**
 * Network Routing Simulator - Core Routing, Validation & Animation Engine
 * Course: ITEC 300 - Computer Communications and Networking (Task 1)
 *
 * Implements:
 * - Graph topology with PC1, Switch 1, Router 1, Router 2, Router 3, Switch 2, PC2
 * - Strict IPv4 validation & subnet identification
 * - Dijkstra's Shortest Path algorithm + dynamic alternative route computation
 * - Hop-by-hop packet forwarding animation with TTL decrement & router lookups
 * - Link failure simulation, automatic failover, and restoration
 */

(function () {
  'use strict';

  /* ==========================================================================
     1. Network Topology, Devices & Links Data Model
     ========================================================================== */

  const DEVICES = {
    PC1: {
      id: 'PC1',
      name: 'PC1',
      type: 'End Host (Workstation)',
      role: 'host',
      ip: '192.168.1.10',
      mask: '255.255.255.0',
      cidr: '/24',
      subnet: '192.168.1.0/24',
      gateway: '192.168.1.1',
      info: 'Source workstation connected to Switch 1 on LAN 1',
      x: 85,
      y: 275,
      svgId: 'node-pc1'
    },
    SW1: {
      id: 'SW1',
      name: 'Switch 1',
      type: 'Layer 2 Ethernet Switch',
      role: 'switch',
      ip: '192.168.1.2',
      mask: '255.255.255.0',
      cidr: '/24',
      subnet: '192.168.1.0/24',
      gateway: '192.168.1.1',
      info: 'Forwards Ethernet frames inside LAN 1 (VLAN 10)',
      x: 225,
      y: 275,
      svgId: 'node-sw1'
    },
    R1: {
      id: 'R1',
      name: 'Router 1 (R1)',
      type: 'Layer 3 Router',
      role: 'router',
      ip: '192.168.1.1 | 10.1.2.1 | 10.1.3.1',
      mask: '/24 & /30',
      cidr: '',
      subnet: 'LAN 1 + WAN Links',
      gateway: '—',
      info: 'Default gateway for LAN 1; connects to R2 and R3',
      x: 375,
      y: 275,
      svgId: 'node-r1'
    },
    R2: {
      id: 'R2',
      name: 'Router 2 (R2)',
      type: 'Layer 3 Core Router',
      role: 'router',
      ip: '10.1.2.2 | 10.2.3.1',
      mask: '255.255.255.252',
      cidr: '/30',
      subnet: '10.1.2.0/30 & 10.2.3.0/30',
      gateway: '—',
      info: 'Transit backbone router bridging R1 and R3 on primary path',
      x: 520,
      y: 140,
      svgId: 'node-r2'
    },
    R3: {
      id: 'R3',
      name: 'Router 3 (R3)',
      type: 'Layer 3 Router',
      role: 'router',
      ip: '192.168.3.1 | 10.2.3.2 | 10.1.3.2',
      mask: '/24 & /30',
      cidr: '',
      subnet: 'LAN 2 + WAN Links',
      gateway: '—',
      info: 'Default gateway for LAN 2; connects to R2 and R1',
      x: 665,
      y: 275,
      svgId: 'node-r3'
    },
    SW2: {
      id: 'SW2',
      name: 'Switch 2',
      type: 'Layer 2 Ethernet Switch',
      role: 'switch',
      ip: '192.168.3.2',
      mask: '255.255.255.0',
      cidr: '/24',
      subnet: '192.168.3.0/24',
      gateway: '192.168.3.1',
      info: 'Forwards Ethernet frames inside LAN 2 (VLAN 20)',
      x: 815,
      y: 275,
      svgId: 'node-sw2'
    },
    PC2: {
      id: 'PC2',
      name: 'PC2',
      type: 'End Host (Workstation)',
      role: 'host',
      ip: '192.168.3.50',
      mask: '255.255.255.0',
      cidr: '/24',
      subnet: '192.168.3.0/24',
      gateway: '192.168.3.1',
      info: 'Destination workstation connected to Switch 2 on LAN 2',
      x: 955,
      y: 275,
      svgId: 'node-pc2'
    }
  };

  const DEFAULT_COSTS = {
    'r1-r2': 10,
    'r2-r3': 10,
    'r1-r3': 35
  };

  const networkLinks = {
    'pc1-sw1': {
      id: 'pc1-sw1',
      label: 'PC1 ↔ Switch 1',
      u: 'PC1',
      v: 'SW1',
      cost: 1,
      active: true,
      isCore: false,
      subnet: '192.168.1.0/24',
      interfaces: { PC1: 'eth0', SW1: 'Fa0/1' },
      svgLineId: 'link-pc1-sw1'
    },
    'sw1-r1': {
      id: 'sw1-r1',
      label: 'Switch 1 ↔ R1',
      u: 'SW1',
      v: 'R1',
      cost: 1,
      active: true,
      isCore: false,
      subnet: '192.168.1.0/24',
      interfaces: { SW1: 'Gi0/1', R1: 'Gi0/0 (192.168.1.1)' },
      svgLineId: 'link-sw1-r1'
    },
    'r1-r2': {
      id: 'r1-r2',
      label: 'R1 ↔ R2',
      u: 'R1',
      v: 'R2',
      cost: 10,
      active: true,
      isCore: true,
      subnet: '10.1.2.0/30',
      interfaces: { R1: 'Gi0/1 (10.1.2.1)', R2: 'Gi0/1 (10.1.2.2)' },
      nextHopIp: { R1: '10.1.2.2', R2: '10.1.2.1' },
      svgLineId: 'link-r1-r2',
      failBadgeId: 'fail-badge-r1-r2',
      tagId: 'tag-r1-r2',
      tagTitle: 'R1 ↔ R2 (Primary)'
    },
    'r2-r3': {
      id: 'r2-r3',
      label: 'R2 ↔ R3',
      u: 'R2',
      v: 'R3',
      cost: 10,
      active: true,
      isCore: true,
      subnet: '10.2.3.0/30',
      interfaces: { R2: 'Gi0/2 (10.2.3.1)', R3: 'Gi0/1 (10.2.3.2)' },
      nextHopIp: { R2: '10.2.3.2', R3: '10.2.3.1' },
      svgLineId: 'link-r2-r3',
      failBadgeId: 'fail-badge-r2-r3',
      tagId: 'tag-r2-r3',
      tagTitle: 'R2 ↔ R3 (Primary)'
    },
    'r1-r3': {
      id: 'r1-r3',
      label: 'R1 ↔ R3',
      u: 'R1',
      v: 'R3',
      cost: 35,
      active: true,
      isCore: true,
      subnet: '10.1.3.0/30',
      interfaces: { R1: 'Gi0/2 (10.1.3.1)', R3: 'Gi0/2 (10.1.3.2)' },
      nextHopIp: { R1: '10.1.3.2', R3: '10.1.3.1' },
      svgLineId: 'link-r1-r3',
      failBadgeId: 'fail-badge-r1-r3',
      tagId: 'tag-r1-r3',
      tagTitle: 'R1 ↔ R3 (Backup Link)'
    },
    'r3-sw2': {
      id: 'r3-sw2',
      label: 'R3 ↔ Switch 2',
      u: 'R3',
      v: 'SW2',
      cost: 1,
      active: true,
      isCore: false,
      subnet: '192.168.3.0/24',
      interfaces: { R3: 'Gi0/0 (192.168.3.1)', SW2: 'Gi0/1' },
      svgLineId: 'link-r3-sw2'
    },
    'sw2-pc2': {
      id: 'sw2-pc2',
      label: 'Switch 2 ↔ PC2',
      u: 'SW2',
      v: 'PC2',
      cost: 1,
      active: true,
      isCore: false,
      subnet: '192.168.3.0/24',
      interfaces: { SW2: 'Fa0/1', PC2: 'eth0' },
      svgLineId: 'link-sw2-pc2'
    }
  };

  const CORE_LINK_IDS = ['r1-r2', 'r2-r3', 'r1-r3'];

  const simState = {
    srcHost: 'PC1',
    dstHost: 'PC2',
    activeRouterTab: 'R1',
    inspectedDevice: 'R1',
    animationSpeedMs: 850,
    isTransmitting: false,
    inStepMode: false,
    currentStepResolve: null,
    transmissionToken: 0,
    deliveryStatus: 'READY',
    lastPrimaryResult: null,
    lastAltResult: null
  };

  /* ==========================================================================
     2. DOM References
     ========================================================================== */

  const el = {
    scenarioPreset: document.getElementById('scenarioPreset'),
    resetAllBtn: document.getElementById('resetAllBtn'),
    resetSimBtn: document.getElementById('resetSimBtn'),

    routeStatusPill: document.getElementById('routeStatusPill'),
    routeStatusText: document.getElementById('routeStatusText'),
    hopCountDisplay: document.getElementById('hopCountDisplay'),
    pathCostDisplay: document.getElementById('pathCostDisplay'),
    topDeliveryDisplay: document.getElementById('topDeliveryDisplay'),

    inspName: document.getElementById('inspName'),
    inspType: document.getElementById('inspType'),
    inspIp: document.getElementById('inspIp'),
    inspStatus: document.getElementById('inspStatus'),
    inspInfo: document.getElementById('inspInfo'),

    srcSelect: document.getElementById('srcSelect'),
    dstSelect: document.getElementById('dstSelect'),
    srcIpInput: document.getElementById('srcIpInput'),
    dstIpInput: document.getElementById('dstIpInput'),
    srcIpHint: document.getElementById('srcIpHint'),
    dstIpHint: document.getElementById('dstIpHint'),
    srcIpError: document.getElementById('srcIpError'),
    dstIpError: document.getElementById('dstIpError'),
    ipValidationAlert: document.getElementById('ipValidationAlert'),

    sendPacketBtn: document.getElementById('sendPacketBtn'),
    stepPacketBtn: document.getElementById('stepPacketBtn'),
    animSpeed: document.getElementById('animSpeed'),

    packetStateBadge: document.getElementById('packetStateBadge'),
    selectedRouteDisplay: document.getElementById('selectedRouteDisplay'),
    selectedRouteMeta: document.getElementById('selectedRouteMeta'),
    altRouteDisplay: document.getElementById('altRouteDisplay'),
    altRouteMeta: document.getElementById('altRouteMeta'),
    forwardingPathChips: document.getElementById('forwardingPathChips'),
    hopExplanation: document.getElementById('hopExplanation'),
    routerDecisionsList: document.getElementById('routerDecisionsList'),
    routingTableBody: document.getElementById('routingTableBody'),

    connectedDevicesCount: document.getElementById('connectedDevicesCount'),
    activeLinksCount: document.getElementById('activeLinksCount'),
    failedLinksCount: document.getElementById('failedLinksCount'),
    deliveryResultText: document.getElementById('deliveryResultText'),
    linkStatusSummary: document.getElementById('linkStatusSummary'),
    deviceStatusBody: document.getElementById('deviceStatusBody'),

    consoleLog: document.getElementById('consoleLog'),
    clearLogBtn: document.getElementById('clearLogBtn'),

    packetLayer: document.getElementById('packetLayer'),
    packetTooltipText: document.getElementById('packetTooltipText'),
    svgIpPC1: document.getElementById('svgIp-PC1'),
    svgIpPC2: document.getElementById('svgIp-PC2')
  };

  /* ==========================================================================
     3. IPv4 Validation & Subnet Utilities
     ========================================================================== */

  /**
   * Validates an IPv4 address string strictly.
   * Returns { valid: boolean, reason: string, octets: number[] }
   */
  function validateIPv4(ipRaw) {
    const ip = (ipRaw || '').trim();
    if (!ip) {
      return { valid: false, reason: 'IP address cannot be empty.' };
    }

    const parts = ip.split('.');
    if (parts.length !== 4) {
      return { valid: false, reason: `"${ip}" must have exactly 4 octets separated by dots (e.g., 192.168.1.10).` };
    }

    const octets = [];
    for (let i = 0; i < 4; i++) {
      const part = parts[i];
      if (!/^\d+$/.test(part)) {
        return { valid: false, reason: `Octet "${part}" in "${ip}" must contain digits 0–255 only.` };
      }
      if (part.length > 1 && part.startsWith('0')) {
        return { valid: false, reason: `Octet "${part}" in "${ip}" cannot have leading zeros.` };
      }
      const num = Number(part);
      if (num < 0 || num > 255) {
        return { valid: false, reason: `Octet ${num} in "${ip}" is out of range (must be 0–255).` };
      }
      octets.push(num);
    }

    if (octets[0] === 0) {
      return { valid: false, reason: `"${ip}" is not a valid host address (0.x.x.x is reserved).` };
    }
    if (octets[3] === 0 || octets[3] === 255) {
      return { valid: false, reason: `"${ip}" ends in .${octets[3]} (reserved as a /24 network or broadcast address).` };
    }

    return { valid: true, ip, octets };
  }

  function getNetwork24(ip) {
    const parts = ip.trim().split('.');
    return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
  }

  function getHostLanName(hostId) {
    return hostId === 'PC1' ? 'LAN 1 (192.168.1.0/24)' : 'LAN 2 (192.168.3.0/24)';
  }

  function clearValidationErrors() {
    el.srcIpInput.classList.remove('invalid');
    el.dstIpInput.classList.remove('invalid');
    el.srcIpError.textContent = '';
    el.dstIpError.textContent = '';
    el.ipValidationAlert.style.display = 'none';
    el.ipValidationAlert.innerHTML = '';
  }

  /**
   * Validates both Source and Destination IP inputs against IPv4 rules and host subnets.
   */
  function validatePacketInputs() {
    clearValidationErrors();

    const srcHost = el.srcSelect.value;
    const dstHost = el.dstSelect.value;
    const srcIp = el.srcIpInput.value.trim();
    const dstIp = el.dstIpInput.value.trim();

    const srcCheck = validateIPv4(srcIp);
    const dstCheck = validateIPv4(dstIp);
    let hasError = false;
    const errorMessages = [];

    if (!srcCheck.valid) {
      el.srcIpInput.classList.add('invalid');
      el.srcIpError.textContent = srcCheck.reason;
      errorMessages.push(`<strong>Source IP Invalid:</strong> ${srcCheck.reason}`);
      hasError = true;
    } else {
      const expectedSrcNet = DEVICES[srcHost].subnet;
      const actualSrcNet = getNetwork24(srcIp);
      if (actualSrcNet !== expectedSrcNet) {
        const msg = `${srcIp} belongs to ${actualSrcNet}, but ${srcHost} is on ${expectedSrcNet}.`;
        el.srcIpInput.classList.add('invalid');
        el.srcIpError.textContent = msg;
        errorMessages.push(`<strong>Source Subnet Mismatch:</strong> ${msg}`);
        hasError = true;
      } else if (srcIp === DEVICES[srcHost].gateway || srcIp === '192.168.1.2' || srcIp === '192.168.3.2') {
        const msg = `${srcIp} is reserved for a router gateway or switch interface.`;
        el.srcIpInput.classList.add('invalid');
        el.srcIpError.textContent = msg;
        errorMessages.push(`<strong>Source IP Conflict:</strong> ${msg}`);
        hasError = true;
      }
    }

    if (!dstCheck.valid) {
      el.dstIpInput.classList.add('invalid');
      el.dstIpError.textContent = dstCheck.reason;
      errorMessages.push(`<strong>Destination IP Invalid:</strong> ${dstCheck.reason}`);
      hasError = true;
    } else if (srcCheck.valid && srcIp === dstIp) {
      const msg = 'Source IP and Destination IP cannot be identical.';
      el.dstIpInput.classList.add('invalid');
      el.dstIpError.textContent = msg;
      errorMessages.push(`<strong>Addressing Error:</strong> ${msg}`);
      hasError = true;
    }

    if (hasError) {
      el.ipValidationAlert.innerHTML = errorMessages.join('<br>');
      el.ipValidationAlert.style.display = 'block';
      return { valid: false, srcIp, dstIp, srcHost, dstHost, errors: errorMessages };
    }

    return {
      valid: true,
      srcIp,
      dstIp,
      srcHost,
      dstHost,
      srcNetwork: getNetwork24(srcIp),
      dstNetwork: getNetwork24(dstIp)
    };
  }

  /* ==========================================================================
     4. Graph & Dijkstra Shortest Path Algorithm
     ========================================================================== */

  function findLinkBetween(u, v) {
    return Object.values(networkLinks).find(
      l => (l.u === u && l.v === v) || (l.u === v && l.v === u)
    );
  }

  function buildAdjacencyGraph(excludedLinkIds = [], ignoreLinkState = false) {
    const graph = {};
    Object.keys(DEVICES).forEach(node => {
      graph[node] = [];
    });

    Object.values(networkLinks).forEach(link => {
      if (excludedLinkIds.includes(link.id)) return;
      if (ignoreLinkState || link.active) {
        graph[link.u].push({ node: link.v, cost: link.cost, linkId: link.id });
        graph[link.v].push({ node: link.u, cost: link.cost, linkId: link.id });
      }
    });

    return graph;
  }

  /**
   * Runs Dijkstra's Shortest Path First (SPF) algorithm on the active graph.
   */
  function runDijkstra(startNode, endNode, excludedLinkIds = [], ignoreLinkState = false) {
    const graph = buildAdjacencyGraph(excludedLinkIds, ignoreLinkState);
    const distances = {};
    const previous = {};
    const unvisited = new Set(Object.keys(DEVICES));

    Object.keys(DEVICES).forEach(node => {
      distances[node] = Infinity;
      previous[node] = null;
    });
    distances[startNode] = 0;

    while (unvisited.size > 0) {
      let closestNode = null;
      let smallestDist = Infinity;

      unvisited.forEach(node => {
        if (distances[node] < smallestDist) {
          smallestDist = distances[node];
          closestNode = node;
        }
      });

      if (closestNode === null || smallestDist === Infinity) break;
      if (closestNode === endNode) break;

      unvisited.delete(closestNode);

      const neighbors = graph[closestNode] || [];
      for (const neighbor of neighbors) {
        if (!unvisited.has(neighbor.node)) continue;
        const candidateDist = distances[closestNode] + neighbor.cost;
        if (candidateDist < distances[neighbor.node]) {
          distances[neighbor.node] = candidateDist;
          previous[neighbor.node] = closestNode;
        }
      }
    }

    const path = [];
    let curr = endNode;
    while (curr !== null) {
      path.unshift(curr);
      curr = previous[curr];
    }

    if (path.length > 0 && path[0] === startNode && distances[endNode] !== Infinity) {
      const routerHops = path.filter(n => DEVICES[n].role === 'router').length;
      return {
        reachable: true,
        path,
        totalCost: distances[endNode],
        hops: routerHops
      };
    }

    return {
      reachable: false,
      path: [],
      totalCost: Infinity,
      hops: 0
    };
  }

  /**
   * Dynamically computes the best alternative path by excluding one core link
   * from the currently selected path at a time and re-running Dijkstra.
   */
  function findAlternativeRoute(startNode, endNode, primaryPath) {
    if (!primaryPath || primaryPath.length < 2) return null;

    let bestAlt = null;
    for (let i = 0; i < primaryPath.length - 1; i++) {
      const link = findLinkBetween(primaryPath[i], primaryPath[i + 1]);
      if (!link || !link.isCore) continue;

      const candidate = runDijkstra(startNode, endNode, [link.id], false);
      if (candidate.reachable) {
        if (!bestAlt || candidate.totalCost < bestAlt.totalCost) {
          bestAlt = candidate;
        }
      }
    }
    return bestAlt;
  }

  function formatPath(path) {
    return path.map(id => (id === 'SW1' ? 'Switch 1' : id === 'SW2' ? 'Switch 2' : id)).join(' → ');
  }

  function getDisabledCoreLinks() {
    return CORE_LINK_IDS.map(id => networkLinks[id]).filter(link => !link.active);
  }

  /* ==========================================================================
     5. Dynamic Routing Tables (FIB)
     ========================================================================== */

  function generateRoutingTableForRouter(routerId) {
    const entries = [];

    if (routerId === 'R1') {
      entries.push({
        dest: '192.168.1.0/24',
        mask: '255.255.255.0',
        nextHop: 'Directly Connected',
        outInterface: 'Gi0/0',
        metric: 0,
        type: 'C',
        status: 'Active'
      });
      entries.push({
        dest: '10.1.2.0/30',
        mask: '255.255.255.252',
        nextHop: 'Directly Connected',
        outInterface: 'Gi0/1',
        metric: 0,
        type: 'C',
        status: networkLinks['r1-r2'].active ? 'Active' : 'Down'
      });
      entries.push({
        dest: '10.1.3.0/30',
        mask: '255.255.255.252',
        nextHop: 'Directly Connected',
        outInterface: 'Gi0/2',
        metric: 0,
        type: 'C',
        status: networkLinks['r1-r3'].active ? 'Active' : 'Down'
      });

      const spfToR3 = runDijkstra('R1', 'R3');
      if (spfToR3.reachable) {
        const nextNode = spfToR3.path[1];
        const link = findLinkBetween('R1', nextNode);
        const isPrimary = nextNode === 'R2';
        entries.push({
          dest: '192.168.3.0/24',
          mask: '255.255.255.0',
          nextHop: `${link.nextHopIp.R1} (${nextNode})`,
          outInterface: link.interfaces.R1.split(' ')[0],
          metric: spfToR3.totalCost + 2,
          type: 'S*',
          status: isPrimary ? 'Active (Primary)' : 'Active (Alternative)'
        });
      } else {
        entries.push({
          dest: '192.168.3.0/24',
          mask: '255.255.255.0',
          nextHop: 'None (Unreachable)',
          outInterface: 'Null0',
          metric: '∞',
          type: 'S*',
          status: 'Down (No Route)'
        });
      }
    } else if (routerId === 'R2') {
      entries.push({
        dest: '10.1.2.0/30',
        mask: '255.255.255.252',
        nextHop: 'Directly Connected',
        outInterface: 'Gi0/1',
        metric: 0,
        type: 'C',
        status: networkLinks['r1-r2'].active ? 'Active' : 'Down'
      });
      entries.push({
        dest: '10.2.3.0/30',
        mask: '255.255.255.252',
        nextHop: 'Directly Connected',
        outInterface: 'Gi0/2',
        metric: 0,
        type: 'C',
        status: networkLinks['r2-r3'].active ? 'Active' : 'Down'
      });

      const spfToR1 = runDijkstra('R2', 'R1');
      if (spfToR1.reachable) {
        const nextNode = spfToR1.path[1];
        const link = findLinkBetween('R2', nextNode);
        entries.push({
          dest: '192.168.1.0/24',
          mask: '255.255.255.0',
          nextHop: `${link.nextHopIp.R2} (${nextNode})`,
          outInterface: link.interfaces.R2.split(' ')[0],
          metric: spfToR1.totalCost + 2,
          type: 'S*',
          status: 'Active'
        });
      } else {
        entries.push({
          dest: '192.168.1.0/24',
          mask: '255.255.255.0',
          nextHop: 'None (Unreachable)',
          outInterface: 'Null0',
          metric: '∞',
          type: 'S*',
          status: 'Down (No Route)'
        });
      }

      const spfToR3 = runDijkstra('R2', 'R3');
      if (spfToR3.reachable) {
        const nextNode = spfToR3.path[1];
        const link = findLinkBetween('R2', nextNode);
        entries.push({
          dest: '192.168.3.0/24',
          mask: '255.255.255.0',
          nextHop: `${link.nextHopIp.R2} (${nextNode})`,
          outInterface: link.interfaces.R2.split(' ')[0],
          metric: spfToR3.totalCost + 2,
          type: 'S*',
          status: 'Active'
        });
      } else {
        entries.push({
          dest: '192.168.3.0/24',
          mask: '255.255.255.0',
          nextHop: 'None (Unreachable)',
          outInterface: 'Null0',
          metric: '∞',
          type: 'S*',
          status: 'Down (No Route)'
        });
      }
    } else if (routerId === 'R3') {
      entries.push({
        dest: '192.168.3.0/24',
        mask: '255.255.255.0',
        nextHop: 'Directly Connected',
        outInterface: 'Gi0/0',
        metric: 0,
        type: 'C',
        status: 'Active'
      });
      entries.push({
        dest: '10.2.3.0/30',
        mask: '255.255.255.252',
        nextHop: 'Directly Connected',
        outInterface: 'Gi0/1',
        metric: 0,
        type: 'C',
        status: networkLinks['r2-r3'].active ? 'Active' : 'Down'
      });
      entries.push({
        dest: '10.1.3.0/30',
        mask: '255.255.255.252',
        nextHop: 'Directly Connected',
        outInterface: 'Gi0/2',
        metric: 0,
        type: 'C',
        status: networkLinks['r1-r3'].active ? 'Active' : 'Down'
      });

      const spfToR1 = runDijkstra('R3', 'R1');
      if (spfToR1.reachable) {
        const nextNode = spfToR1.path[1];
        const link = findLinkBetween('R3', nextNode);
        const isPrimary = nextNode === 'R2';
        entries.push({
          dest: '192.168.1.0/24',
          mask: '255.255.255.0',
          nextHop: `${link.nextHopIp.R3} (${nextNode})`,
          outInterface: link.interfaces.R3.split(' ')[0],
          metric: spfToR1.totalCost + 2,
          type: 'S*',
          status: isPrimary ? 'Active (Primary)' : 'Active (Alternative)'
        });
      } else {
        entries.push({
          dest: '192.168.1.0/24',
          mask: '255.255.255.0',
          nextHop: 'None (Unreachable)',
          outInterface: 'Null0',
          metric: '∞',
          type: 'S*',
          status: 'Down (No Route)'
        });
      }
    }

    return entries;
  }

  /* ==========================================================================
     6. UI Rendering & Synchronization
     ========================================================================== */

  function logEvent(type, prefix, message) {
    const now = new Date();
    const timestamp = `[${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}]`;

    const line = document.createElement('div');
    line.className = `log-line ${type}`;

    const timeSpan = document.createElement('span');
    timeSpan.className = 'log-time';
    timeSpan.textContent = timestamp;

    const prefixSpan = document.createElement('span');
    prefixSpan.className = 'log-prefix';
    prefixSpan.textContent = `[${prefix}]`;

    const msgSpan = document.createElement('span');
    msgSpan.className = 'log-msg';
    msgSpan.innerHTML = message;

    line.appendChild(timeSpan);
    line.appendChild(prefixSpan);
    line.appendChild(msgSpan);

    el.consoleLog.appendChild(line);
    el.consoleLog.scrollTop = el.consoleLog.scrollHeight;
  }

  function setDeliveryStatus(statusKey, labelText) {
    simState.deliveryStatus = statusKey;
    el.topDeliveryDisplay.textContent = labelText;
    el.deliveryResultText.textContent = labelText;

    el.packetStateBadge.textContent = labelText;
    el.packetStateBadge.className = `delivery-pill ${statusKey.toLowerCase()}`;
  }

  function renderRoutingTable() {
    const entries = generateRoutingTableForRouter(simState.activeRouterTab);
    el.routingTableBody.innerHTML = '';

    entries.forEach(entry => {
      const tr = document.createElement('tr');
      const isDown = entry.status.includes('Down');
      const isAlt = entry.status.includes('Alternative');
      const badgeClass = isDown ? 'down' : isAlt ? 'backup' : 'active';

      tr.innerHTML = `
        <td><strong>${entry.dest}</strong></td>
        <td>${entry.mask}</td>
        <td>${entry.nextHop}</td>
        <td><code>${entry.outInterface}</code></td>
        <td>${entry.metric}</td>
        <td><strong>${entry.type}</strong></td>
        <td><span class="route-status-badge ${badgeClass}">${entry.status}</span></td>
      `;
      el.routingTableBody.appendChild(tr);
    });
  }

  function renderPathChips(path, activeIndex = -1) {
    el.forwardingPathChips.innerHTML = '';
    if (!path || path.length === 0) {
      el.forwardingPathChips.innerHTML = '<span class="route-box-meta" style="color:#dc2626;font-weight:600;">No available forwarding path</span>';
      return;
    }

    path.forEach((nodeId, idx) => {
      const chip = document.createElement('span');
      let cls = 'path-chip';
      if (idx === activeIndex) cls += ' active-hop';
      else if (activeIndex > idx) cls += ' visited';
      chip.className = cls;
      chip.textContent = nodeId === 'SW1' ? 'Switch 1' : nodeId === 'SW2' ? 'Switch 2' : nodeId;
      el.forwardingPathChips.appendChild(chip);

      if (idx < path.length - 1) {
        const arrow = document.createElement('span');
        arrow.className = 'path-arrow';
        arrow.textContent = '→';
        el.forwardingPathChips.appendChild(arrow);
      }
    });
  }

  function renderDeviceInspector(deviceId) {
    simState.inspectedDevice = deviceId;
    const dev = DEVICES[deviceId];
    if (!dev) return;

    Object.values(DEVICES).forEach(d => {
      const nodeEl = document.getElementById(d.svgId);
      if (nodeEl) nodeEl.classList.toggle('inspected', d.id === deviceId);
    });

    const isReachable = isDeviceConnectedToCore(deviceId);
    el.inspName.textContent = dev.name;
    el.inspType.textContent = dev.type;
    el.inspIp.textContent = `${dev.ip}${dev.cidr ? dev.cidr : ''}`;
    el.inspStatus.textContent = isReachable ? 'Online' : 'Isolated (WAN Link Down)';
    el.inspStatus.className = `status-chip ${isReachable ? 'online' : 'offline'}`;
    el.inspInfo.textContent = dev.info;
  }

  function isDeviceConnectedToCore(deviceId) {
    if (deviceId === 'R2') {
      return networkLinks['r1-r2'].active || networkLinks['r2-r3'].active;
    }
    if (deviceId === 'R1') {
      return networkLinks['r1-r2'].active || networkLinks['r1-r3'].active;
    }
    if (deviceId === 'R3') {
      return networkLinks['r2-r3'].active || networkLinks['r1-r3'].active;
    }
    return true;
  }

  function renderNetworkStatus() {
    const allLinks = Object.values(networkLinks);
    const activeLinks = allLinks.filter(l => l.active);
    const failedLinks = allLinks.filter(l => !l.active);

    const onlineDevices = Object.keys(DEVICES).filter(id => isDeviceConnectedToCore(id)).length;
    el.connectedDevicesCount.textContent = `${onlineDevices} / ${Object.keys(DEVICES).length}`;
    el.activeLinksCount.textContent = `${activeLinks.length} / ${allLinks.length}`;
    el.failedLinksCount.textContent = String(failedLinks.length);

    el.linkStatusSummary.innerHTML = '';
    CORE_LINK_IDS.forEach(id => {
      const link = networkLinks[id];
      const chip = document.createElement('span');
      chip.className = `link-mini-chip ${link.active ? 'up' : 'down'}`;
      chip.textContent = `${link.label}: ${link.active ? 'Active' : 'Disabled'}`;
      el.linkStatusSummary.appendChild(chip);
    });

    el.deviceStatusBody.innerHTML = '';
    Object.values(DEVICES).forEach(dev => {
      const tr = document.createElement('tr');
      const online = isDeviceConnectedToCore(dev.id);
      tr.innerHTML = `
        <td><strong>${dev.name}</strong></td>
        <td>${dev.type}</td>
        <td><code>${dev.ip}</code></td>
        <td><code>${dev.gateway}</code></td>
        <td><span class="route-status-badge ${online ? 'active' : 'down'}">${online ? 'Connected' : 'WAN Isolated'}</span></td>
      `;
      el.deviceStatusBody.appendChild(tr);
    });
  }

  function syncSvgLinkLabels() {
    CORE_LINK_IDS.forEach(id => {
      const link = networkLinks[id];
      const tagEl = document.getElementById(link.tagId);
      if (tagEl) {
        tagEl.classList.toggle('down', !link.active);
        const subText = tagEl.querySelector('.label-text-sub');
        if (subText) {
          subText.textContent = link.active
            ? `${link.subnet} • Cost: ${link.cost}`
            : `${link.subnet} • DISABLED`;
        }
      }
    });
  }

  /**
   * Recalculates Dijkstra primary & alternative paths and updates all dashboard panels.
   */
  function recalculateAndRenderTopology() {
    const srcNode = el.srcSelect.value;
    const dstNode = el.dstSelect.value;
    simState.srcHost = srcNode;
    simState.dstHost = dstNode;

    const currentResult = runDijkstra(srcNode, dstNode);
    const baselineResult = runDijkstra(srcNode, dstNode, [], true);
    const altResult = currentResult.reachable
      ? findAlternativeRoute(srcNode, dstNode, currentResult.path)
      : null;

    simState.lastPrimaryResult = currentResult;
    simState.lastAltResult = altResult;

    // 1. Update SVG links and Link Controller cards
    Object.values(networkLinks).forEach(link => {
      const lineEl = document.getElementById(link.svgLineId);
      const failBadge = link.failBadgeId ? document.getElementById(link.failBadgeId) : null;
      const linkCard = document.getElementById(`linkCard-${link.id}`);
      const toggleBtn = document.getElementById(`toggleBtn-${link.id}`);

      if (lineEl) {
        lineEl.classList.remove('failed', 'path-highlight', 'alt-highlight');
        if (!link.active) {
          lineEl.classList.add('failed');
        }
      }

      if (failBadge) {
        failBadge.style.display = link.active ? 'none' : 'block';
      }

      if (linkCard && toggleBtn) {
        linkCard.classList.toggle('down', !link.active);
        if (link.active) {
          toggleBtn.className = 'btn btn-toggle btn-link-active';
          toggleBtn.querySelector('.btn-label').textContent = 'Enabled';
        } else {
          toggleBtn.className = 'btn btn-toggle btn-link-down';
          toggleBtn.querySelector('.btn-label').textContent = 'Disabled';
        }
      }
    });

    // Determine whether current path is primary (baseline) or an alternative failover
    const isFailoverRoute = currentResult.reachable &&
      baselineResult.reachable &&
      currentResult.path.join('>') !== baselineResult.path.join('>');

    // 2. Highlight active route on SVG
    if (currentResult.reachable) {
      for (let i = 0; i < currentResult.path.length - 1; i++) {
        const link = findLinkBetween(currentResult.path[i], currentResult.path[i + 1]);
        if (link) {
          const lineEl = document.getElementById(link.svgLineId);
          if (lineEl) {
            lineEl.classList.add(isFailoverRoute ? 'alt-highlight' : 'path-highlight');
          }
        }
      }
    }

    // 3. Identify disabled links on the original baseline route
    const brokenBaselineLinks = [];
    for (let i = 0; i < baselineResult.path.length - 1; i++) {
      const l = findLinkBetween(baselineResult.path[i], baselineResult.path[i + 1]);
      if (l && !l.active) brokenBaselineLinks.push(l.label);
    }

    // 4. Update Banner & Routing Information Panel
    const selectedBox = document.querySelector('.selected-box');
    selectedBox.classList.remove('failover', 'failed');

    if (currentResult.reachable) {
      const pathText = formatPath(currentResult.path);
      el.hopCountDisplay.textContent = String(currentResult.hops);
      el.pathCostDisplay.textContent = String(currentResult.totalCost);
      el.selectedRouteDisplay.textContent = pathText;
      el.selectedRouteMeta.textContent = `Total Cost: ${currentResult.totalCost} • ${currentResult.hops} Router Hops`;

      if (isFailoverRoute) {
        selectedBox.classList.add('failover');
        el.routeStatusPill.className = 'status-pill warning';
        el.routeStatusText.textContent = `Alternative Route Active: ${pathText}`;
        if (!simState.isTransmitting) {
          el.hopExplanation.className = 'routing-explanation warning';
          el.hopExplanation.innerHTML = `<strong>Failover Rerouting Active:</strong> The original primary route (<code>${formatPath(baselineResult.path)}</code>) is unavailable because <strong>${brokenBaselineLinks.join(', ')}</strong> is disabled. Dijkstra automatically selected the backup route <code>${pathText}</code> (Cost: ${currentResult.totalCost}).`;
        }
      } else {
        el.routeStatusPill.className = 'status-pill active';
        el.routeStatusText.textContent = `Primary Route Active: ${pathText}`;
        if (!simState.isTransmitting) {
          el.hopExplanation.className = 'routing-explanation';
          el.hopExplanation.innerHTML = `<strong>Optimal Route Ready:</strong> Dijkstra selected <code>${pathText}</code> (Total Metric: ${currentResult.totalCost}, Router Hops: ${currentResult.hops}).`;
        }
      }

      if (altResult) {
        el.altRouteDisplay.textContent = formatPath(altResult.path);
        el.altRouteMeta.textContent = `Backup Available • Cost: ${altResult.totalCost} (${altResult.hops} Router Hops)`;
      } else {
        el.altRouteDisplay.textContent = 'None available';
        el.altRouteMeta.textContent = 'No secondary path remains if an active core link fails';
      }

      renderPathChips(currentResult.path);
    } else {
      selectedBox.classList.add('failed');
      el.routeStatusPill.className = 'status-pill error';
      el.routeStatusText.textContent = 'No Available Route • Network Partitioned';
      el.hopCountDisplay.textContent = '0';
      el.pathCostDisplay.textContent = '∞';
      el.selectedRouteDisplay.textContent = 'No Route Available';
      el.selectedRouteMeta.textContent = 'Destination network unreachable';
      el.altRouteDisplay.textContent = 'None available';
      el.altRouteMeta.textContent = 'All router-to-router paths are disconnected';
      renderPathChips([]);

      if (!simState.isTransmitting) {
        const disabledNames = getDisabledCoreLinks().map(l => l.label).join(', ') || 'WAN links';
        el.hopExplanation.className = 'routing-explanation error';
        el.hopExplanation.innerHTML = `<strong>Route Unavailable:</strong> No active path connects <strong>${srcNode}</strong> to <strong>${dstNode}</strong> because <strong>${disabledNames}</strong> ${getDisabledCoreLinks().length === 1 ? 'is' : 'are'} disabled. Packets cannot reach the destination.`;
      }
    }

    syncSvgLinkLabels();
    renderRoutingTable();
    renderNetworkStatus();
    renderDeviceInspector(simState.inspectedDevice);
  }

  /* ==========================================================================
     7. Packet Animation & Hop-by-Hop Forwarding Simulation
     ========================================================================== */

  function setNodeActiveHighlight(nodeId, isActive) {
    const dev = DEVICES[nodeId];
    if (!dev) return;
    const nodeEl = document.getElementById(dev.svgId);
    if (nodeEl) nodeEl.classList.toggle('active-hop', isActive);
  }

  function clearAllNodeHighlights() {
    Object.values(DEVICES).forEach(dev => {
      const nodeEl = document.getElementById(dev.svgId);
      if (nodeEl) nodeEl.classList.remove('active-hop');
    });
  }

  function animatePacketSegment(startDev, endDev, durationMs, token) {
    return new Promise(resolve => {
      const startTime = performance.now();

      function step(now) {
        if (token !== simState.transmissionToken) {
          resolve(false);
          return;
        }
        const progress = Math.min((now - startTime) / durationMs, 1);
        const ease = 0.5 - Math.cos(progress * Math.PI) / 2;
        const x = startDev.x + (endDev.x - startDev.x) * ease;
        const y = startDev.y + (endDev.y - startDev.y) * ease;
        el.packetLayer.setAttribute('transform', `translate(${x}, ${y})`);

        if (progress < 1) {
          requestAnimationFrame(step);
        } else {
          resolve(true);
        }
      }

      requestAnimationFrame(step);
    });
  }

  function waitMs(ms, token) {
    return new Promise(resolve => {
      setTimeout(() => resolve(token === simState.transmissionToken), ms);
    });
  }

  function addDecisionEntry(html, isError = false) {
    const placeholder = el.routerDecisionsList.querySelector('.decision-placeholder');
    if (placeholder) placeholder.remove();

    const li = document.createElement('li');
    if (isError) li.className = 'decision-error';
    li.innerHTML = html;
    el.routerDecisionsList.appendChild(li);
  }

  function abortActiveTransmission() {
    simState.transmissionToken += 1;
    if (simState.currentStepResolve) {
      const resolve = simState.currentStepResolve;
      simState.currentStepResolve = null;
      resolve();
    }
    simState.isTransmitting = false;
    simState.inStepMode = false;
    el.packetLayer.style.display = 'none';
    clearAllNodeHighlights();
    el.sendPacketBtn.disabled = false;
    el.stepPacketBtn.disabled = false;
  }

  /**
   * Executes steps 1–10 of logical packet forwarding:
   * Read & validate IPs -> Identify source network -> Find route ->
   * Animate hop-by-hop -> Show router decisions -> Display SUCCESS or FAILED.
   */
  async function transmitPacket(isStepMode = false) {
    if (simState.isTransmitting) return;

    // Steps 1-3: Read and validate source & destination IP addresses
    const validation = validatePacketInputs();
    if (!validation.valid) {
      setDeliveryStatus('FAILED', 'FAILED (Invalid IP)');
      el.hopExplanation.className = 'routing-explanation error';
      el.hopExplanation.innerHTML = `<strong>Validation Error:</strong> Packet was not sent. ${validation.errors.join(' ')}`;
      el.routerDecisionsList.innerHTML = '<li class="decision-error">Packet creation aborted due to invalid IP address configuration.</li>';
      logEvent('error', 'IP-VALIDATION', `Packet rejected: ${validation.errors.join(' ')}`);
      return;
    }

    const { srcIp, dstIp, srcHost, dstHost, srcNetwork, dstNetwork } = validation;
    const expectedDstNet = DEVICES[dstHost].subnet;

    // Update SVG host IP labels to match valid input IPs
    if (srcHost === 'PC1') el.svgIpPC1.textContent = `${srcIp}/24`;
    if (srcHost === 'PC2') el.svgIpPC2.textContent = `${srcIp}/24`;
    if (dstHost === 'PC1' && dstNetwork === '192.168.1.0/24') el.svgIpPC1.textContent = `${dstIp}/24`;
    if (dstHost === 'PC2' && dstNetwork === '192.168.3.0/24') el.svgIpPC2.textContent = `${dstIp}/24`;

    // Step 4: Identify source network and create packet
    el.routerDecisionsList.innerHTML = '';
    logEvent('info', 'PACKET', `Packet created at <strong>${srcHost}</strong> (Src: <code>${srcIp}</code> [${srcNetwork}] &rarr; Dst: <code>${dstIp}</code> [${dstNetwork}], TTL: 64).`);

    // Handle case where Destination IP is on an unknown subnet (not LAN 1 or LAN 2)
    const isUnknownDstSubnet = dstNetwork !== '192.168.1.0/24' && dstNetwork !== '192.168.3.0/24';
    const isSameLan = dstNetwork === srcNetwork;

    if (isSameLan) {
      setDeliveryStatus('FAILED', 'FAILED (Local Subnet)');
      el.hopExplanation.className = 'routing-explanation warning';
      el.hopExplanation.innerHTML = `<strong>Same Subnet Detected:</strong> Destination <code>${dstIp}</code> is inside source network <code>${srcNetwork}</code>, so traffic stays on the local switch without traversing the routers. Choose a destination IP in <code>${expectedDstNet}</code> to test multi-router routing.`;
      addDecisionEntry(`<strong>${srcHost}:</strong> Destination <code>${dstIp}</code> is on local subnet <code>${srcNetwork}</code> (no router forwarding required).`, true);
      logEvent('warning', 'LOCAL-LAN', `Destination <code>${dstIp}</code> is on the same subnet as <code>${srcIp}</code>. Select a remote destination (e.g., <code>${DEVICES[dstHost].ip}</code>) to route across R1–R3.`);
      return;
    }

    if (!isUnknownDstSubnet && dstNetwork !== expectedDstNet) {
      setDeliveryStatus('FAILED', 'FAILED (Subnet Mismatch)');
      el.dstIpInput.classList.add('invalid');
      el.dstIpError.textContent = `Destination ${dstIp} does not match ${dstHost}'s network (${expectedDstNet}).`;
      logEvent('error', 'SUBNET-CHECK', `Destination IP <code>${dstIp}</code> belongs to <code>${dstNetwork}</code>, which does not match selected destination ${dstHost} (${expectedDstNet}).`);
      return;
    }

    // Step 5: Compute route dynamically using Dijkstra
    const result = isUnknownDstSubnet
      ? runDijkstra(srcHost, srcHost === 'PC1' ? 'R1' : 'R3')
      : runDijkstra(srcHost, dstHost);

    const baselineResult = runDijkstra(srcHost, dstHost, [], true);
    const isFailover = !isUnknownDstSubnet && result.reachable &&
      result.path.join('>') !== baselineResult.path.join('>');

    if (!result.reachable) {
      setDeliveryStatus('FAILED', 'FAILED (No Route)');
      const broken = getDisabledCoreLinks().map(l => l.label).join(', ');
      el.hopExplanation.className = 'routing-explanation error';
      el.hopExplanation.innerHTML = `<strong>Delivery Failed:</strong> No route exists from <code>${srcNetwork}</code> to <code>${dstNetwork}</code> because <strong>${broken}</strong> ${getDisabledCoreLinks().length === 1 ? 'is' : 'are'} disabled. Router returned <strong>ICMP Destination Unreachable</strong>.`;
      addDecisionEntry(`<strong>${srcHost === 'PC1' ? 'Router 1' : 'Router 3'}:</strong> Routing table lookup for <code>${dstNetwork}</code> found <strong>No Route (Null0)</strong>. Packet dropped.`, true);
      logEvent('error', 'LINK-FAIL', `Link failure prevents reaching <code>${dstIp}</code>. No alternative route exists.`);
      logEvent('error', 'FAILED', `Packet delivery <strong>FAILED</strong> (ICMP Type 3, Code 0: Destination Network Unreachable).`);
      return;
    }

    if (isFailover) {
      logEvent('warning', 'REROUTE', `Primary path unavailable; alternative route selected: <code>${formatPath(result.path)}</code>.`);
    } else if (!isUnknownDstSubnet) {
      logEvent('info', 'ROUTE-FOUND', `Selected optimal route: <code>${formatPath(result.path)}</code> (Cost: ${result.totalCost}).`);
    }

    // Step 6-8: Start hop-by-hop simulation
    const token = ++simState.transmissionToken;
    simState.isTransmitting = true;
    simState.inStepMode = isStepMode;
    el.sendPacketBtn.disabled = true;
    el.stepPacketBtn.disabled = true;
    setDeliveryStatus('SENDING', 'TRANSMITTING');

    let ttl = 64;
    const path = result.path;
    const startDev = DEVICES[path[0]];

    el.packetLayer.style.display = 'block';
    el.packetLayer.setAttribute('transform', `translate(${startDev.x}, ${startDev.y})`);
    el.packetTooltipText.textContent = `TTL: ${ttl} • ${srcIp} → ${dstIp}`;

    for (let i = 0; i < path.length - 1; i++) {
      if (token !== simState.transmissionToken) return;

      const fromId = path[i];
      const toId = path[i + 1];
      const fromDev = DEVICES[fromId];
      const toDev = DEVICES[toId];
      const link = findLinkBetween(fromId, toId);

      clearAllNodeHighlights();
      setNodeActiveHighlight(fromId, true);
      renderPathChips(path, i);

      if (simState.inStepMode) {
        el.stepPacketBtn.disabled = false;
        el.hopExplanation.className = 'routing-explanation';
        el.hopExplanation.innerHTML = `<strong>Step Mode:</strong> Packet is at <strong>${fromDev.name}</strong>. Click <strong>STEP HOP</strong> to forward to <strong>${toDev.name}</strong>.`;
        await new Promise(res => { simState.currentStepResolve = res; });
        if (token !== simState.transmissionToken) return;
        el.stepPacketBtn.disabled = true;
      }

      if (link && !link.active) {
        setDeliveryStatus('FAILED', 'FAILED (Link Cut)');
        el.hopExplanation.className = 'routing-explanation error';
        el.hopExplanation.innerHTML = `<strong>Delivery Failed Mid-Transit:</strong> Connection <strong>${link.label}</strong> was disabled while the packet was in flight.`;
        addDecisionEntry(`<strong>${fromDev.name}:</strong> Interface to ${toDev.name} went DOWN. Packet dropped.`, true);
        logEvent('error', 'LINK-FAIL', `Connection <code>${link.label}</code> failed mid-flight. Delivery FAILED.`);
        abortActiveTransmission();
        setDeliveryStatus('FAILED', 'FAILED (Link Cut)');
        return;
      }

      const animOk = await animatePacketSegment(fromDev, toDev, simState.animationSpeedMs, token);
      if (!animOk) return;

      clearAllNodeHighlights();
      setNodeActiveHighlight(toId, true);
      renderPathChips(path, i + 1);

      if (toDev.role === 'switch') {
        logEvent('forward', toId === 'SW1' ? 'SWITCH-1' : 'SWITCH-2', `<strong>${toDev.name}:</strong> Layer 2 MAC lookup complete; forwarding Ethernet frame toward <strong>${DEVICES[path[i + 2]] ? DEVICES[path[i + 2]].name : dstHost}</strong>.`);
      } else if (toDev.role === 'router') {
        logEvent('forward', `ROUTER-${toId.replace('R', '')}`, `Packet received by <strong>${toDev.name}</strong>.`);

        if (isUnknownDstSubnet) {
          addDecisionEntry(`<strong>${toDev.name}:</strong> Checked routing table for <code>${dstNetwork}</code> &rarr; <strong>No matching route</strong>. Packet dropped (ICMP Unreachable).`, true);
          logEvent('error', `ROUTER-${toId.replace('R', '')}`, `Routing table checked: network <code>${dstNetwork}</code> is unknown. Packet dropped!`);
          logEvent('error', 'FAILED', `Packet delivery <strong>FAILED</strong>: Destination network <code>${dstNetwork}</code> does not exist in routing tables.`);
          el.hopExplanation.className = 'routing-explanation error';
          el.hopExplanation.innerHTML = `<strong>Delivery Failed at ${toDev.name}:</strong> <code>${dstIp}</code> belongs to unknown network <code>${dstNetwork}</code>, which is not in ${toDev.name}'s routing table.`;
          setDeliveryStatus('FAILED', 'FAILED (Unknown Net)');
          await waitMs(900, token);
          if (token !== simState.transmissionToken) return;
          el.packetLayer.style.display = 'none';
          clearAllNodeHighlights();
          simState.isTransmitting = false;
          el.sendPacketBtn.disabled = false;
          el.stepPacketBtn.disabled = false;
          return;
        }

        ttl -= 1;
        el.packetTooltipText.textContent = `TTL: ${ttl} • ${srcIp} → ${dstIp}`;

        const nextHopId = path[i + 2];
        const nextLink = nextHopId ? findLinkBetween(toId, nextHopId) : null;
        const outPort = nextLink ? nextLink.interfaces[toId] : 'Gi0/0';
        const nextHopIp = nextLink && nextLink.nextHopIp ? nextLink.nextHopIp[toId] : dstIp;

        const decisionHtml = `<strong>${toDev.name}:</strong> Matched <code>${dstNetwork}</code> &rarr; Forwarding via <code>${outPort}</code> to <strong>${DEVICES[nextHopId].name}</strong> (Next-Hop: <code>${nextHopIp}</code>, TTL: ${ttl + 1} &rarr; ${ttl}).`;
        addDecisionEntry(decisionHtml);

        logEvent('forward', `ROUTER-${toId.replace('R', '')}`, `Routing table checked for <code>${dstNetwork}</code>. Forwarding packet to <strong>${DEVICES[nextHopId].name}</strong> via <code>${outPort}</code> (TTL=${ttl}).`);
        el.hopExplanation.className = isFailover ? 'routing-explanation warning' : 'routing-explanation';
        el.hopExplanation.innerHTML = decisionHtml;

        const ok = await waitMs(Math.max(simState.animationSpeedMs * 0.35, 220), token);
        if (!ok) return;
      }
    }

    // Step 9-10: Destination reached successfully
    setDeliveryStatus('SUCCESS', 'SUCCESS');
    el.hopExplanation.className = 'routing-explanation success';
    el.hopExplanation.innerHTML = `<strong>SUCCESS!</strong> Destination <strong>${dstHost} (<code>${dstIp}</code>)</strong> received the packet from <code>${srcIp}</code> via <code>${formatPath(path)}</code> with final <strong>TTL = ${ttl}</strong>.`;
    logEvent('success', 'SUCCESS', `Destination <strong>${dstHost} (${dstIp})</strong> reached successfully! Path: <code>${formatPath(path)}</code> &bull; Final TTL: <strong>${ttl}</strong>.`);

    simState.isTransmitting = false;
    simState.inStepMode = false;
    el.sendPacketBtn.disabled = false;
    el.stepPacketBtn.disabled = false;

    const doneOk = await waitMs(900, token);
    if (!doneOk) return;

    el.packetLayer.style.display = 'none';
    clearAllNodeHighlights();
    renderPathChips(path);
  }

  /* ==========================================================================
     8. Link Controls & Test Scenario Presets (Tests 1–6)
     ========================================================================== */

  function toggleLink(linkId) {
    const link = networkLinks[linkId];
    if (!link) return;

    link.active = !link.active;
    if (link.active) {
      logEvent('success', 'LINK-UP', `Connection <strong>${link.label}</strong> enabled. Recalculating shortest path...`);
    } else {
      logEvent('warning', 'LINK-FAIL', `Link failure detected: <strong>${link.label}</strong> disabled. Checking for alternative routes...`);
    }

    if (!simState.isTransmitting && (simState.deliveryStatus === 'SUCCESS' || simState.deliveryStatus === 'FAILED')) {
      setDeliveryStatus('READY', 'READY');
    }

    el.scenarioPreset.value = 'custom';
    recalculateAndRenderTopology();

    if (simState.lastPrimaryResult && simState.lastPrimaryResult.reachable) {
      const activePath = formatPath(simState.lastPrimaryResult.path);
      if (!link.active) {
        logEvent('info', 'REROUTE', `Alternative route selected: <code>${activePath}</code> (Cost: ${simState.lastPrimaryResult.totalCost}).`);
      } else {
        logEvent('info', 'CONVERGED', `Active route updated: <code>${activePath}</code> (Cost: ${simState.lastPrimaryResult.totalCost}).`);
      }
    } else {
      logEvent('error', 'NO-ROUTE', `No available route between <strong>${simState.srcHost}</strong> and <strong>${simState.dstHost}</strong>.`);
    }
  }

  function resetToDefaults(quiet = false) {
    abortActiveTransmission();

    Object.values(networkLinks).forEach(l => {
      l.active = true;
      if (DEFAULT_COSTS[l.id]) l.cost = DEFAULT_COSTS[l.id];
    });

    CORE_LINK_IDS.forEach(id => {
      const costInput = document.getElementById(`cost-${id}`);
      if (costInput) costInput.value = DEFAULT_COSTS[id];
    });

    el.srcSelect.value = 'PC1';
    el.dstSelect.value = 'PC2';
    el.srcIpInput.value = DEVICES.PC1.ip;
    el.dstIpInput.value = DEVICES.PC2.ip;
    el.svgIpPC1.textContent = `${DEVICES.PC1.ip}/24`;
    el.svgIpPC2.textContent = `${DEVICES.PC2.ip}/24`;
    el.srcIpHint.textContent = 'Default Gateway: 192.168.1.1 • Mask: 255.255.255.0';
    el.dstIpHint.textContent = 'Target Subnet: 192.168.3.0/24 • Mask: 255.255.255.0';
    clearValidationErrors();

    el.routerDecisionsList.innerHTML = '<li class="decision-placeholder">Click <strong>SEND PACKET</strong> or <strong>STEP HOP</strong> to view each router\'s live forwarding lookup.</li>';
    setDeliveryStatus('READY', 'READY');
    recalculateAndRenderTopology();

    if (!quiet) {
      logEvent('info', 'RESET', 'Simulator reset to default topology, IP addresses, and link states.');
    }
  }

  function applyScenario(key) {
    if (key === 'custom') return;
    abortActiveTransmission();

    if (key === 'test1') {
      resetToDefaults(true);
      el.scenarioPreset.value = 'test1';
      logEvent('info', 'TEST-1', '<strong>Test 1 (Normal Packet Transfer):</strong> All links enabled. Click <strong>SEND PACKET</strong> to route from PC1 to PC2 via R1 &rarr; R2 &rarr; R3.');
    } else if (key === 'test2') {
      resetToDefaults(true);
      el.scenarioPreset.value = 'test2';
      networkLinks['r1-r2'].active = false;
      recalculateAndRenderTopology();
      logEvent('warning', 'TEST-2', '<strong>Test 2 (Link Failure):</strong> Link <strong>R1 &harr; R2</strong> disabled. Simulator detected failure and computed alternative route via <strong>R1 &rarr; R3</strong>.');
    } else if (key === 'test3') {
      resetToDefaults(true);
      el.scenarioPreset.value = 'test3';
      networkLinks['r1-r2'].active = false;
      recalculateAndRenderTopology();
      logEvent('warning', 'TEST-3', '<strong>Test 3 (Alternative Routing):</strong> Sending packet while <strong>R1 &harr; R2</strong> is disabled...');
      transmitPacket(false);
    } else if (key === 'test4') {
      resetToDefaults(true);
      el.scenarioPreset.value = 'test4';
      networkLinks['r1-r2'].active = false;
      networkLinks['r1-r3'].active = false;
      recalculateAndRenderTopology();
      logEvent('error', 'TEST-4', '<strong>Test 4 (No Available Route):</strong> Links <strong>R1 &harr; R2</strong> and <strong>R1 &harr; R3</strong> disabled. Network is partitioned.');
    } else if (key === 'test5') {
      resetToDefaults(true);
      el.scenarioPreset.value = 'test5';
      logEvent('success', 'TEST-5', '<strong>Test 5 (Restore Connection):</strong> Previously disabled links re-enabled. Primary route <strong>R1 &rarr; R2 &rarr; R3</strong> restored.');
    } else if (key === 'test6') {
      resetToDefaults(true);
      el.scenarioPreset.value = 'test6';
      el.srcIpInput.value = '999.168.1.10';
      logEvent('error', 'TEST-6', '<strong>Test 6 (Invalid IP Address):</strong> Entered invalid IP <code>999.168.1.10</code> and running validation...');
      transmitPacket(false);
    }
  }

  /* ==========================================================================
     9. Event Listeners & Initialization
     ========================================================================== */

  function setupEventListeners() {
    el.sendPacketBtn.addEventListener('click', () => transmitPacket(false));

    el.stepPacketBtn.addEventListener('click', () => {
      if (simState.isTransmitting && simState.currentStepResolve) {
        const resolve = simState.currentStepResolve;
        simState.currentStepResolve = null;
        resolve();
      } else {
        transmitPacket(true);
      }
    });

    el.resetAllBtn.addEventListener('click', () => {
      el.scenarioPreset.value = 'test1';
      resetToDefaults();
    });

    el.resetSimBtn.addEventListener('click', () => {
      el.scenarioPreset.value = 'test1';
      resetToDefaults();
    });

    el.scenarioPreset.addEventListener('change', e => {
      applyScenario(e.target.value);
    });

    el.animSpeed.addEventListener('change', e => {
      simState.animationSpeedMs = parseInt(e.target.value, 10) || 850;
    });

    el.srcSelect.addEventListener('change', () => {
      const src = el.srcSelect.value;
      const dst = src === 'PC1' ? 'PC2' : 'PC1';
      el.dstSelect.value = dst;
      el.srcIpInput.value = DEVICES[src].ip;
      el.dstIpInput.value = DEVICES[dst].ip;
      el.srcIpHint.textContent = `Default Gateway: ${DEVICES[src].gateway} • Mask: 255.255.255.0`;
      el.dstIpHint.textContent = `Target Subnet: ${DEVICES[dst].subnet} • Mask: 255.255.255.0`;
      clearValidationErrors();
      recalculateAndRenderTopology();
    });

    el.dstSelect.addEventListener('change', () => {
      const dst = el.dstSelect.value;
      const src = dst === 'PC2' ? 'PC1' : 'PC2';
      el.srcSelect.value = src;
      el.srcIpInput.value = DEVICES[src].ip;
      el.dstIpInput.value = DEVICES[dst].ip;
      el.srcIpHint.textContent = `Default Gateway: ${DEVICES[src].gateway} • Mask: 255.255.255.0`;
      el.dstIpHint.textContent = `Target Subnet: ${DEVICES[dst].subnet} • Mask: 255.255.255.0`;
      clearValidationErrors();
      recalculateAndRenderTopology();
    });

    [el.srcIpInput, el.dstIpInput].forEach(input => {
      input.addEventListener('input', () => {
        clearValidationErrors();
        if (simState.deliveryStatus === 'FAILED') {
          setDeliveryStatus('READY', 'READY');
        }
      });
    });

    // Router Routing Table Tabs
    const tabBtns = document.querySelectorAll('.tab-btn');
    tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        tabBtns.forEach(b => {
          b.classList.remove('active');
          b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        simState.activeRouterTab = btn.getAttribute('data-router');
        renderRoutingTable();
      });
    });

    // Core Link Toggles, Cost Inputs, and Clickable SVG Hit Lines / Badges
    CORE_LINK_IDS.forEach(linkId => {
      const btn = document.getElementById(`toggleBtn-${linkId}`);
      if (btn) btn.addEventListener('click', () => toggleLink(linkId));

      const costInput = document.getElementById(`cost-${linkId}`);
      if (costInput) {
        costInput.addEventListener('change', e => {
          const val = parseInt(e.target.value, 10);
          if (!isNaN(val) && val >= 1 && val <= 99) {
            networkLinks[linkId].cost = val;
            logEvent('info', 'METRIC', `Updated <strong>${networkLinks[linkId].label}</strong> cost metric to <strong>${val}</strong>.`);
            recalculateAndRenderTopology();
          } else {
            e.target.value = networkLinks[linkId].cost;
          }
        });
      }

      const hitLine = document.getElementById(`hit-${linkId}`);
      const tag = document.getElementById(`tag-${linkId}`);
      [hitLine, tag].forEach(node => {
        if (!node) return;
        node.addEventListener('click', () => toggleLink(linkId));
        node.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleLink(linkId);
          }
        });
      });
    });

    // Clickable SVG Devices for Inspector & Router Tab Sync
    Object.values(DEVICES).forEach(dev => {
      const nodeEl = document.getElementById(dev.svgId);
      if (!nodeEl) return;
      const onInspect = () => {
        renderDeviceInspector(dev.id);
        if (dev.role === 'router') {
          const tabBtn = document.querySelector(`.tab-btn[data-router="${dev.id}"]`);
          if (tabBtn) tabBtn.click();
        }
      };
      nodeEl.addEventListener('click', onInspect);
      nodeEl.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onInspect();
        }
      });
    });

    el.clearLogBtn.addEventListener('click', () => {
      el.consoleLog.innerHTML = '';
      logEvent('info', 'SYSTEM', 'Activity log cleared.');
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    resetToDefaults(true);
    logEvent('info', 'SYSTEM', 'Network Routing Simulator ready. Topology loaded: PC1 &rarr; Switch 1 &rarr; R1 &rarr; R2 &rarr; R3 &rarr; Switch 2 &rarr; PC2 (with R1 &harr; R3 backup link).');
  });
})();
