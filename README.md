# Network Routing Simulator (Task 1 — Cisco Packet Tracer Style)

**Course:** ITEC 300 – Computer Communications and Networking  
**Technologies:** HTML5, CSS3, Vanilla JavaScript (ES6+), SVG  
**Dependencies:** None (Runs 100% locally in any modern web browser)

---

## 1. Project Introduction

The **Network Routing Simulator** is an interactive, light-themed educational web application inspired by **Cisco Packet Tracer**. It models how IPv4 packets travel from a source computer across Layer 2 switches and three interconnected Layer 3 routers to reach a destination computer on a remote subnet—and how routers automatically recalculate an alternative route when a link fails.

---

## 2. Project Objectives

- Demonstrate end-to-end IPv4 packet forwarding across multiple subnets (`192.168.1.0/24` and `192.168.3.0/24`).
- Visualize the roles of **end hosts (`PC1`, `PC2`)**, **Layer 2 switches (`Switch 1`, `Switch 2`)**, and **Layer 3 routers (`Router 1`, `Router 2`, `Router 3`)**.
- Implement dynamic shortest-path routing using **Dijkstra's Shortest Path First (SPF)** algorithm without hardcoded failover paths.
- Teach students how **link failures**, **routing tables (FIB)**, **Time-To-Live (TTL)** decrements, **alternative routing**, and **IPv4 address validation** work in real networks.

---

## 3. Features

1. **Interactive Light-Themed Network Topology (SVG):**
   - Visualizes `PC1 → Switch 1 → Router 1 → Router 2 → Router 3 → Switch 2 → PC2` along with a redundant `Router 1 ↔ Router 3` backup connection.
   - Color-coded status indicators: **Green** for active links, **Red** (dashed with `✕`) for failed/disabled links, and **Orange** for animated packet movement and failover paths.
   - Clickable router-to-router connections (directly on the diagram or via toggle buttons) and clickable devices to inspect IP, subnet, gateway, and online status.
2. **Logical Packet-Forwarding Engine:**
   - Validates source and destination IPv4 addresses, identifies source and destination networks, animates packet traversal hop-by-hop, decrements TTL at every router, and reports `SUCCESS` or `FAILED`.
   - Supports both continuous **SEND PACKET** mode and **STEP HOP** study mode with adjustable animation speed (`0.5x`, `1.0x`, `2.0x`).
3. **Dynamic Dijkstra Routing & Alternative Path Discovery:**
   - Computes both the **Current Selected Route** and **Alternative Route** dynamically from active graph edges and configurable link cost metrics.
   - Explains clearly why an original route is unavailable when a link goes down.
4. **Live Routing Tables & Network Status:**
   - Tabbed Forwarding Information Base (FIB) views for `Router 1`, `Router 2`, and `Router 3`.
   - Real-time counts for connected devices, active links, failed links, and packet delivery status.
5. **Live Packet Activity Log & Learning Panel:**
   - Step-by-step event console recording packet creation, switch/router lookups, link failures, rerouting, and final delivery results.
   - Six beginner-friendly educational cards explaining core networking concepts with examples from the simulator.

---

## 4. Network Topology Explanation

The topology connects two Local Area Networks (LAN 1 and LAN 2) through a three-router WAN core:

```text
[PC1: 192.168.1.10/24] ── [Switch 1: 192.168.1.2/24] ── [Router 1 (R1)]
                                                          │           \
                       (Primary: 10.1.2.0/30, Cost 10) ───┘            \ (Backup: 10.1.3.0/30, Cost 35)
                                                          ▼             ▼
                                                   [Router 2 (R2)] ──▶ [Router 3 (R3)] ── [Switch 2] ── [PC2: 192.168.3.50/24]
                                                 (Primary: 10.2.3.0/30, Cost 10)
```

- **LAN 1 (`192.168.1.0/24`):** Contains `PC1`, `Switch 1`, and `Router 1`'s `Gi0/0` interface (`192.168.1.1`, the default gateway for LAN 1).
- **WAN Core (`/30` point-to-point links):**
  - `R1 ↔ R2` (`10.1.2.0/30`, cost `10`) and `R2 ↔ R3` (`10.2.3.0/30`, cost `10`) form the **primary route** through all three routers (total WAN cost `20`, total path cost `24`).
  - `R1 ↔ R3` (`10.1.3.0/30`, cost `35`) provides a **redundant backup link** so traffic can still cross between LAN 1 and LAN 2 if `R1 ↔ R2` or `R2 ↔ R3` fails.
- **LAN 2 (`192.168.3.0/24`):** Contains `Router 3`'s `Gi0/0` interface (`192.168.3.1`, the default gateway for LAN 2), `Switch 2`, and `PC2`.

---

## 5. IP Addressing Table

| Device | Interface | IP Address | Subnet Mask | Default Gateway | Role / Description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **PC1** | `eth0` | `192.168.1.10` | `255.255.255.0` (`/24`) | `192.168.1.1` | Source computer on LAN 1 |
| **Switch 1** | `VLAN 10` | `192.168.1.2` | `255.255.255.0` (`/24`) | `192.168.1.1` | Layer 2 access switch for LAN 1 |
| **Router 1 (R1)** | `Gi0/0` | `192.168.1.1` | `255.255.255.0` (`/24`) | — | Default gateway for LAN 1 |
| **Router 1 (R1)** | `Gi0/1` | `10.1.2.1` | `255.255.255.252` (`/30`) | — | WAN link to Router 2 (`R1 ↔ R2`) |
| **Router 1 (R1)** | `Gi0/2` | `10.1.3.1` | `255.255.255.252` (`/30`) | — | Backup WAN link to Router 3 (`R1 ↔ R3`) |
| **Router 2 (R2)** | `Gi0/1` | `10.1.2.2` | `255.255.255.252` (`/30`) | — | WAN link from Router 1 (`R1 ↔ R2`) |
| **Router 2 (R2)** | `Gi0/2` | `10.2.3.1` | `255.255.255.252` (`/30`) | — | WAN link to Router 3 (`R2 ↔ R3`) |
| **Router 3 (R3)** | `Gi0/1` | `10.2.3.2` | `255.255.255.252` (`/30`) | — | WAN link from Router 2 (`R2 ↔ R3`) |
| **Router 3 (R3)** | `Gi0/2` | `10.1.3.2` | `255.255.255.252` (`/30`) | — | Backup WAN link from Router 1 (`R1 ↔ R3`) |
| **Router 3 (R3)** | `Gi0/0` | `192.168.3.1` | `255.255.255.0` (`/24`) | — | Default gateway for LAN 2 |
| **Switch 2** | `VLAN 20` | `192.168.3.2` | `255.255.255.0` (`/24`) | `192.168.3.1` | Layer 2 access switch for LAN 2 |
| **PC2** | `eth0` | `192.168.3.50` | `255.255.255.0` (`/24`) | `192.168.3.1` | Destination computer on LAN 2 |

---

## 6. How Packet Forwarding Works

When you click **SEND PACKET**, the simulator executes a logical 10-step forwarding pipeline:

1. Reads the **Source IP** and **Destination IP** fields.
2. Validates IPv4 syntax, octet range (`0–255`), and subnet membership.
3. Identifies the source network (e.g., `192.168.1.0/24`) and destination network (`192.168.3.0/24`).
4. Runs **Dijkstra's algorithm** over currently active links to select the lowest-cost path.
5. Sends the frame from `PC1` through `Switch 1` (Layer 2 switching) to its default gateway `Router 1`.
6. Each router (`R1`, `R2`, `R3`) checks its routing table for the destination network, decrements `TTL` by `1`, and forwards out the selected interface toward the next-hop IP.
7. `Router 3` delivers the packet to `Switch 2`, which forwards it to `PC2`.
8. Updates **Packet Delivery Status** to **SUCCESS** (or **FAILED** with an explanation if no route or invalid IP).

---

## 7. How Alternative Routing Works

Alternative routing is calculated **dynamically** using graph state—never hardcoded:

- Every active link is stored in an adjacency graph with its current `active` flag and `cost` metric.
- `runDijkstra(startNode, endNode)` ignores any disabled link (`active === false`), automatically discovering the lowest-cost surviving route whenever topology changes occur.
- `findAlternativeRoute(startNode, endNode, primaryPath)` temporarily excludes each active core link on the selected path to compute and display the best available backup route in real time.
- When a primary link such as `R1 ↔ R2` is disabled, `R1`'s routing table switches `192.168.3.0/24` from `10.1.2.2 (Gi0/1)` to `10.1.3.2 (Gi0/2)` and traffic automatically fails over to `PC1 → Switch 1 → R1 → R3 → Switch 2 → PC2`.

---

## 8. How to Run the Application Locally

No build tools, package managers, or external libraries are required.

### Option A: Open Directly in Browser
1. Open the project folder `CCN-Case-Study`.
2. Double-click `index.html` (or right-click **Open With > Chrome / Edge / Firefox**).

### Option B: Run via Python Local HTTP Server (Recommended)
```bash
cd "C:\Users\aryan\OneDrive\Documents\ITEC-300-Computer-Communications-and-Networking\ITEC-300-CCN-Project\CCN-Case-Study"
python -m http.server 8000
```
Then open your browser to:
```text
http://localhost:8000
```

---

## 9. How to Test All Six Scenarios

You can run every test either manually using the interface controls or directly via the **Test Scenario** dropdown in the header:

| Scenario | Steps to Execute | Expected Result |
| :--- | :--- | :--- |
| **Test 1: Normal Packet Transfer** | Keep all links enabled and default IPs (`192.168.1.10` → `192.168.3.50`). Click **SEND PACKET**. | Packet animates along `PC1 → Switch 1 → R1 → R2 → R3 → Switch 2 → PC2`, logs each router's decision, and shows **SUCCESS**. |
| **Test 2: Link Failure** | Click **Enabled** on `Router 1 ↔ Router 2` (or click the link directly on the SVG diagram) to disable it. | Link turns red with `✕`, simulator explains why the original route is unavailable, and selects alternative route `PC1 → Switch 1 → R1 → R3 → Switch 2 → PC2`. |
| **Test 3: Alternative Routing** | With `R1 ↔ R2` still disabled, click **SEND PACKET**. | Packet animates along the newly computed orange alternative route through `R1 → R3` and delivers with **SUCCESS**. |
| **Test 4: No Available Route** | Disable `Router 1 ↔ Router 3` as well (so both `R1 ↔ R2` and `R1 ↔ R3` are disabled), then click **SEND PACKET**. | Delivery fails with **FAILED (No Route)** and explains that no path exists between LAN 1 and LAN 2 (`ICMP Destination Unreachable`). |
| **Test 5: Restore Connection** | Re-enable `Router 1 ↔ Router 2` and `Router 1 ↔ Router 3` (or click **RESET**). | Network status returns to green and the primary route `R1 → R2 → R3` is restored. |
| **Test 6: Invalid IP Address** | Enter `999.168.1.10` (or `192.168.1`) in **Source IP Address** and click **SEND PACKET**. | Packet creation is blocked, inline validation error explains why the IP is invalid, and status reports **FAILED (Invalid IP)**. |

---

## 10. Technologies Used

- **HTML5:** Semantic dashboard layout (`index.html`)
- **CSS3:** Modern light-theme design system, CSS Grid & Flexbox, keyframe animations (`style.css`)
- **SVG:** Scalable interactive network topology with clickable links, devices, and animated packet graphic
- **Vanilla JavaScript (ES6+):** IPv4 validation, Dijkstra SPF graph routing, dynamic FIB tables, animation engine, and live activity log (`script.js`)
