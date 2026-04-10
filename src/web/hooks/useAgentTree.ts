import { useMemo, useCallback } from "react";
import {
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type OnNodesChange,
  type OnEdgesChange,
} from "@xyflow/react";
import type { SessionState, AgentNode, AgentStatus } from "@shared/types";
import { layoutAgentTree } from "../utils/layout";
import { getStatusHex } from "../utils/format";

interface UseAgentTreeReturn {
  nodes: Node[];
  edges: Edge[];
  onNodesChange: OnNodesChange;
  onEdgesChange: OnEdgesChange;
}

function flattenTree(
  agent: AgentNode,
  nodes: Node[],
  edges: Edge[],
): void {
  const node: Node = {
    id: agent.id,
    type: "agentNode",
    position: { x: 0, y: 0 },
    data: { ...agent },
  };
  nodes.push(node);

  for (const child of agent.children) {
    const edge: Edge = {
      id: `${agent.id}->${child.id}`,
      source: agent.id,
      target: child.id,
      animated: child.status === "active" || child.status === "spawning",
      style: {
        stroke: getStatusHex(child.status),
        strokeWidth: 2,
      },
    };
    edges.push(edge);
    flattenTree(child, nodes, edges);
  }
}

export function useAgentTree(session: SessionState | null): UseAgentTreeReturn {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  useMemo(() => {
    if (!session) {
      setNodes([]);
      setEdges([]);
      return;
    }

    const rawNodes: Node[] = [];
    const rawEdges: Edge[] = [];
    flattenTree(session.rootAgent, rawNodes, rawEdges);

    const layoutNodes = layoutAgentTree(rawNodes, rawEdges);
    setNodes(layoutNodes);
    setEdges(rawEdges);
  }, [session, setNodes, setEdges]);

  return { nodes, edges, onNodesChange, onEdgesChange };
}
