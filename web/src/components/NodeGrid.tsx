"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import DynamicGrid from "./DynamicGrid";

export interface NodeData {
  name: string;
  status: "online" | "offline";
  panel_version: string;
  xray_version: string;
  uptime?: number;
  panel_url?: string;
}

export interface NodeGridProps {
  nodes: NodeData[];
  mainNode?: NodeData;
  admin?: boolean;
}

export function NodeGrid({ nodes, mainNode, admin = false }: NodeGridProps) {
  const { t } = useLanguage();

  const formatUptimeLabel = (seconds: number | undefined): string | undefined => {
    if (!seconds) return undefined;
    const hours = Math.floor(seconds / 3600);
    if (hours <= 0) return undefined;
    const days = Math.floor(hours / 24);
    if (days > 0) return t("texts.duration_days", { days });
    return t("texts.uptime_hours", { hours });
  };

  const renderNodeCard = (node: NodeData, isMain = false) => {
    const online = node.status === "online";
    const uptimeStr = formatUptimeLabel(node.uptime);
    const className = [
      "node-card",
      online ? "node-card--online" : "node-card--offline",
      isMain ? "node-card--main" : "",
    ]
      .filter(Boolean)
      .join(" ");

    const content = (
      <>
        <div className="node-card__header">
          <span className={`activity-dot ${online ? "online" : "offline"}`} />
          <span className="node-card__name">{node.name}</span>
          {admin && node.panel_url ? (
            <span className="node-card__open" aria-hidden="true">
              ↗
            </span>
          ) : null}
        </div>
        <div className="node-card__meta">
          <span>
            {t("texts.3x_ui")}: {node.panel_version || "-"}
          </span>
          <span>
            {t("texts.xray_label")}: {node.xray_version || "-"}
          </span>
          {uptimeStr && (
            <span>
              {t("texts.uptime")}: {uptimeStr}
            </span>
          )}
        </div>
      </>
    );

    return admin && node.panel_url ? (
      <button
        key={node.name}
        type="button"
        className={`${className} node-card--link`}
        onClick={() => {
          window.open(node.panel_url, "_blank", "noopener,noreferrer");
        }}
        aria-label={`${node.name} - ${t("texts.3x_ui")}`}
      >
        {content}
      </button>
    ) : (
      <div key={node.name} className={className}>
        {content}
      </div>
    );
  };

  return (
    <div className="node-stack">
      {mainNode ? renderNodeCard(mainNode, true) : null}
      {nodes.length > 0 ? (
        <DynamicGrid className="node-list">{nodes.map((node) => renderNodeCard(node))}</DynamicGrid>
      ) : null}
    </div>
  );
}
