"use client";

import { useEffect, useRef, type RefObject } from "react";
import type Konva from "konva";
import { Ellipse, Group, Image as KImage, Layer, Rect, Stage, Text, Transformer } from "react-konva";
import type { DesignDocument, DesignElement } from "@/types/design";
import { useImage } from "@/lib/editor/useImage";

export interface EditorCanvasProps {
  doc: DesignDocument;
  selectedId: string | null;
  zoom: number;
  showReference: boolean;
  assetUrls: Record<string, string>;
  stageRef: RefObject<Konva.Stage | null>;
  onSelect: (id: string | null) => void;
  onPatch: (id: string, patch: Partial<Omit<DesignElement, "id" | "style">>) => void;
}

const HIT_FILL = "rgba(0,0,0,0)"; // invisible but still receives pointer events

export default function EditorCanvas({ doc, selectedId, zoom, showReference, assetUrls, stageRef, onSelect, onPatch }: EditorCanvasProps) {
  const trRef = useRef<Konva.Transformer>(null);
  const reference = useImage(assetUrls[doc.original.assetId]);
  const { width: W, height: H } = doc.canvas;

  // Attach the Transformer to the selected node. Re-run when elements change so it follows moves/resizes.
  useEffect(() => {
    const stage = stageRef.current;
    const tr = trRef.current;
    if (!stage || !tr) return;
    const node = selectedId ? stage.findOne(`#${selectedId}`) : null;
    const el = doc.elements.find((e) => e.id === selectedId);
    tr.nodes(node && el && !el.locked ? [node] : []);
    tr.getLayer()?.batchDraw();
  }, [selectedId, doc.elements, stageRef]);

  const ordered = [...doc.elements].sort((a, b) => a.zIndex - b.zIndex);

  return (
    <Stage
      ref={stageRef}
      width={W * zoom}
      height={H * zoom}
      scaleX={zoom}
      scaleY={zoom}
      onMouseDown={(e) => {
        // Click on empty canvas (stage or the background rect) clears the selection.
        if (e.target === e.target.getStage() || e.target.name() === "bg") onSelect(null);
      }}
      onTouchStart={(e) => {
        if (e.target === e.target.getStage() || e.target.name() === "bg") onSelect(null);
      }}
    >
      <Layer>
        <Rect name="bg" x={0} y={0} width={W} height={H} fill={doc.canvas.background} />
        {showReference && reference && <KImage name="ui-only" image={reference} x={0} y={0} width={W} height={H} opacity={0.5} listening={false} />}
        {ordered.filter((e) => e.visible).map((el) => (
          <ElementNode key={el.id} el={el} imageUrl={el.assetId ? assetUrls[el.assetId] : undefined} onSelect={onSelect} onPatch={onPatch} />
        ))}
        <Transformer
          ref={trRef}
          name="ui-only"
          rotateEnabled
          keepRatio={false}
          anchorSize={9}
          borderStroke="#2563eb"
          anchorStroke="#2563eb"
          boundBoxFunc={(oldBox, newBox) => (Math.abs(newBox.width) < 6 || Math.abs(newBox.height) < 6 ? oldBox : newBox)}
        />
      </Layer>
    </Stage>
  );
}

function ElementNode({
  el,
  imageUrl,
  onSelect,
  onPatch,
}: {
  el: DesignElement;
  imageUrl?: string;
  onSelect: EditorCanvasProps["onSelect"];
  onPatch: EditorCanvasProps["onPatch"];
}) {
  const img = useImage(imageUrl);
  const s = el.style;
  const sw = s.stroke && s.strokeWidth > 0 ? s.strokeWidth : 0;

  return (
    <Group
      id={el.id}
      x={el.x}
      y={el.y}
      rotation={el.rotation}
      opacity={el.opacity}
      draggable={!el.locked}
      onMouseDown={() => onSelect(el.id)}
      onTouchStart={() => onSelect(el.id)}
      onDragEnd={(e) => onPatch(el.id, { x: Math.round(e.target.x()), y: Math.round(e.target.y()) })}
      onTransformEnd={(e) => {
        // The Transformer changes scaleX/scaleY. Bake the scale into real width/height (the JSON is the
        // source of truth) and reset the scale to 1 so the next render matches the node exactly.
        const node = e.target;
        const width = Math.min(20000, Math.max(2, Math.round(el.width * node.scaleX())));
        const height = Math.min(20000, Math.max(2, Math.round(el.height * node.scaleY())));
        node.scaleX(1);
        node.scaleY(1);
        onPatch(el.id, { x: Math.round(node.x()), y: Math.round(node.y()), width, height, rotation: Math.round(node.rotation() * 100) / 100 });
      }}
    >
      <Rect width={el.width} height={el.height} fill={HIT_FILL} />
      {renderBody(el, img, sw)}
    </Group>
  );
}

function fontStyle(weight: number): string {
  if (weight >= 700) return "bold";
  return weight === 400 ? "normal" : String(weight);
}

function renderBody(el: DesignElement, img: HTMLImageElement | null, sw: number) {
  const s = el.style;
  const inner = { x: sw / 2, y: sw / 2, width: Math.max(1, el.width - sw), height: Math.max(1, el.height - sw) };
  switch (el.type) {
    case "rectangle":
      return <Rect {...inner} fill={s.fill ?? undefined} stroke={s.stroke ?? undefined} strokeWidth={sw} cornerRadius={s.cornerRadius} />;
    case "circle":
      return (
        <Ellipse
          x={el.width / 2}
          y={el.height / 2}
          radiusX={inner.width / 2}
          radiusY={inner.height / 2}
          fill={s.fill ?? undefined}
          stroke={s.stroke ?? undefined}
          strokeWidth={sw}
        />
      );
    case "image":
      return img ? (
        <>
          <KImage image={img} width={el.width} height={el.height} cornerRadius={s.cornerRadius} />
          {sw > 0 && <Rect {...inner} stroke={s.stroke ?? undefined} strokeWidth={sw} cornerRadius={s.cornerRadius} listening={false} />}
        </>
      ) : (
        <>
          <Rect {...inner} fill={s.fill ?? "#e2e8f0"} stroke={s.stroke ?? undefined} strokeWidth={sw} cornerRadius={s.cornerRadius} />
          <Text width={el.width} height={el.height} text="image" align="center" verticalAlign="middle" fill="#64748b" fontSize={14} listening={false} />
        </>
      );
    case "text":
      return (
        <>
          {(s.fill || sw > 0) && <Rect {...inner} fill={s.fill ?? undefined} stroke={s.stroke ?? undefined} strokeWidth={sw} cornerRadius={s.cornerRadius} />}
          <Text
            width={el.width}
            height={el.height}
            text={el.text ?? ""}
            fontFamily={s.fontFamily}
            fontSize={s.fontSize}
            fontStyle={fontStyle(s.fontWeight)}
            fill={s.textColor}
            align={s.textAlign}
            lineHeight={s.lineHeight}
            verticalAlign="top"
            wrap="word"
            listening={false}
          />
        </>
      );
    case "button":
      return (
        <>
          <Rect {...inner} fill={s.fill ?? undefined} stroke={s.stroke ?? undefined} strokeWidth={sw} cornerRadius={s.cornerRadius} />
          <Text
            x={12}
            width={Math.max(1, el.width - 24)}
            height={el.height}
            text={el.text ?? ""}
            fontFamily={s.fontFamily}
            fontSize={s.fontSize}
            fontStyle={fontStyle(s.fontWeight)}
            fill={s.textColor}
            align={s.textAlign}
            lineHeight={s.lineHeight}
            verticalAlign="middle"
            wrap="word"
            listening={false}
          />
        </>
      );
  }
}
