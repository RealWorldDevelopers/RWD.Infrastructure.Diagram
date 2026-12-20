# User Guide — InfraDraw

**InfraDraw** (`RWD.Infrastructure.Diagram`) is a self-hosted homelab inventory, documentation wiki, and interactive network topology tool.

---

## Navigation & Pages

| Page | Route | Purpose |
| :--- | :--- | :--- |
| **Dashboard** | `/` | High-level inventory counts and quick links across your environment. |
| **Hardware** | `/hardware` | Track physical servers and hosts (hostname, IP/MAC, CPU, RAM, OS, make/model, serial, location). |
| **Virtual Machines** | `/vms` | Document VMs and assign each VM to a parent physical hardware host. |
| **Applications** | `/apps` | Catalog services and web apps with host/VM mapping, port, HTTP/HTTPS flag, and clickable URLs. |
| **Storage** | `/storage` | Manage storage pools and disks attached to hardware or VMs. |
| **Network Shares** | `/shares` | Document SMB/NFS shares hosted on storage pools. |
| **Networks** | `/networks` | Define subnets, VLANs, gateways, colors, manage network members, and inspect subnet IP usage. |
| **Topology Map** | `/map` | Interactive Cytoscape.js diagram showing hardware, VMs, apps, storage, networks, and relationships. |
| **Documents** | `/documents` | Hierarchical Markdown wiki for runbooks, setup guides, and configuration notes. |
| **Settings** | `/settings` | Export the full database to JSON or restore from a JSON snapshot. |
| **Help** | `/help` | In-app reference and MIT license/version details. |

---

## Key Workflows

### 1. Modeling Your Infrastructure
1. Add physical servers under **Hardware** (`/hardware`).
2. Add **Virtual Machines** (`/vms`) and link them to their host hardware.
3. Add **Applications** (`/apps`), **Storage** (`/storage`), and **Network Shares** (`/shares`).
4. Define **Networks** (`/networks`) and attach hosts, VMs, or apps with their per-network IP addresses.

### 2. Managing Networks, Members & Subnet IPs (`/networks`)
- **Network Members:** Click **Members** on a network row (or open the **Edit** modal on `/hardware` or `/vms`) to link Hardware, Virtual Machines, or Applications to a network with an optional IP address. Linked networks display as color-coded badges on `/hardware` and `/vms` and automatically connect on the Topology Map (`/map`).
- **Subnet IP List (`IPs`):** Click **IPs** on any network with a valid IPv4 CIDR subnet (e.g., `192.168.1.0/24`) to inspect **Total Usable**, **Used**, and **Available** counts:
  - **Used:** IPs assigned to the network's gateway, `NetworkMember` records, or matching primary `ipAddress` fields on Hardware, VMs, or Apps.
  - **Reserved:** Network and broadcast addresses (for `/30` and larger subnets) are displayed as **Reserved** and cannot be assigned.
  - **Available:** Unassigned usable host IPs can be filtered (**All / Used / Available**), searched by IP or host name, and quickly assigned via the **Assign** button.

### 3. Using the Topology Map (`/map`)
- Drag nodes to arrange your diagram; positions persist automatically via `/api/map/layout`.
- Create or remove directed **Relationships** between entities to document dependencies.
- Network memberships automatically render as edges between member nodes and their network node, labeled with the assigned IP.

### 4. Global Search
- Use the search bar to query across hardware, VMs, applications, storage pools, networks, and documents (`/api/inventory/search`).

### 5. Backup & Restore (`/settings`)
- **Export:** Downloads a complete JSON snapshot of all inventory tables, map layouts, and documents (`/api/inventory/export`).
- **Import:** Restores a previously exported JSON snapshot (`/api/inventory/import`), replacing existing data. Always export a backup before importing.
