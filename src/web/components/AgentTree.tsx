import React, { useMemo, useEffect, useCallback } from "react";
import {
  ReactFlow,
  Controls,
  MiniMap,
  Background,
  BackgroundVariant,
  useReactFlow,
  ReactFlowProvider,
  type Node,
  type Edge,
  type OnNodesChange,
  type OnEdgesChange,
  type NodeMouseHandler,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import AgentNodeComponent from "./AgentNode";

const nodeTypes = {
  agentNode: AgentNodeComponent,
};

interface AgentTreeInnerProps {
  nodes: Node[];
  edges: Edge[];
  onNodesChange: OnNodesChange;
  onEdgesChange: OnEdgesChange;
  onSelectNode: (nodeId: string) => void;
}

function AgentTreeInner({
  nodes,
  edges,
  onNodesChange,
  onEdgesChange,
  onSelectNode,
}: AgentTreeInnerProps) {
  const { fitView } = useReactFlow();

  // Fit view when node count changes
  useEffect(() => {
    if (nodes.length > 0) {
      // Small delay to let React Flow finish rendering
      const timeout = setTimeout(() => {
        fitView({ padding: 0.2, duration: 300 });
      }, 100);
      return () => clearTimeout(timeout);
    }
  }, [nodes.length, fitView]);

  const handleNodeClick: NodeMouseHandler = useCallback(
    (_event, node) => {
      onSelectNode(node.id);
    },
    [onSelectNode],
  );

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onNodeClick={handleNodeClick}
      nodeTypes={nodeTypes}
      fitView
      proOptions={{ hideAttribution: true }}
      minZoom={0.2}
      maxZoom={2}
      defaultEdgeOptions={{
        type: "smoothstep",
      }}
    >
      <Controls
        position="bottom-left"
        showInteractive={false}
      />
      <MiniMap
        position="bottom-right"
        nodeColor={(node) => {
          const data = node.data as { status?: string };
          switch (data?.status) {
            case "active":
              return "#22c55e";
            case "completed":
              return "#3b82f6";
            case "failed":
              return "#ef4444";
            case "spawning":
              return "#eab308";
            default:
              return "#6b7280";
          }
        }}
        maskColor="rgba(15, 23, 42, 0.7)"
        style={{ backgroundColor: "#1e293b" }}
      />
      <Background
        variant={BackgroundVariant.Dots}
        gap={20}
        size={1}
        color="#1e293b"
      />
    </ReactFlow>
  );
}

interface AgentTreeProps {
  nodes: Node[];
  edges: Edge[];
  onNodesChange: OnNodesChange;
  onEdgesChange: OnEdgesChange;
  onSelectNode: (nodeId: string) => void;
}

export default function AgentTree(props: AgentTreeProps) {
  return (
    <ReactFlowProvider>
      <AgentTreeInner {...props} />
    </ReactFlowProvider>
  );
}
