import { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';

import { api, type SunburstNode } from '../api';
import { AsyncBoundary } from '../components';
import { useAsync } from '../useAsync';

// Color scale from the FSD: red (0%) -> orange (50%) -> yellow (75%) -> green (100%).
const color = d3
  .scaleLinear<string>()
  .domain([0, 50, 75, 100])
  .range(['#d64545', '#e08e0b', '#f2d024', '#1f9d55'])
  .clamp(true);

interface HierNode extends d3.HierarchyRectangularNode<SunburstNode> {
  current?: d3.HierarchyRectangularNode<SunburstNode>;
  target?: d3.HierarchyRectangularNode<SunburstNode>;
}

interface Tooltip {
  x: number;
  y: number;
  node: SunburstNode;
}

export function SunburstPage() {
  const { data, error, loading } = useAsync(() => api.sunburst());

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Route Sunburst</h1>
          <p className="subtitle">
            Drill down from IPv4 to /8, /16, /21, and /24. Arc color reflects the average
            optimization of all networks in the block.
          </p>
        </div>
      </header>

      <AsyncBoundary loading={loading} error={error}>
        {data && <Sunburst data={data} />}
      </AsyncBoundary>
    </section>
  );
}

function Sunburst({ data }: { data: SunburstNode }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomRef = useRef<(node: HierNode) => void>(() => {});
  const [breadcrumb, setBreadcrumb] = useState<string[]>([data.name]);
  const [tooltip, setTooltip] = useState<Tooltip | undefined>();

  const width = 680;
  const radius = width / 6;

  const root = useMemo(() => {
    const hierarchy = d3
      .hierarchy<SunburstNode>(data)
      .sum((d) => (d.children && d.children.length ? 0 : d.routeCount))
      .sort((a, b) => prefixKey(a.data.prefix) - prefixKey(b.data.prefix));

    // Equal-angle layout: every parent's arc is divided evenly among its
    // populated children, so all siblings share the same angular size at
    // each level (all /8 equal, each /8's /16 children equal, etc.).
    // Route volume is intentionally NOT used for sizing — it drives color
    // and the tooltip instead.
    const laidOut = hierarchy as unknown as HierNode;
    laidOut.x0 = 0;
    laidOut.x1 = 2 * Math.PI;
    laidOut.y0 = 0;
    laidOut.y1 = 1;
    hierarchy.eachBefore((node) => {
      const parent = node as HierNode;
      if (!parent.children) {
        return;
      }
      const step = (parent.x1 - parent.x0) / parent.children.length;
      parent.children.forEach((childNode, index) => {
        const child = childNode as unknown as HierNode;
        child.x0 = parent.x0 + index * step;
        child.x1 = parent.x0 + (index + 1) * step;
        child.y0 = childNode.depth;
        child.y1 = childNode.depth + 1;
      });
    });

    return laidOut;
  }, [data]);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) {
      return;
    }

    root.each((d) => ((d as HierNode).current = d));

    const arc = d3
      .arc<d3.HierarchyRectangularNode<SunburstNode>>()
      .startAngle((d) => d.x0)
      .endAngle((d) => d.x1)
      .padAngle((d) => Math.min((d.x1 - d.x0) / 2, 0.005))
      .padRadius(radius * 1.5)
      .innerRadius((d) => d.y0 * radius)
      .outerRadius((d) => Math.max(d.y0 * radius, d.y1 * radius - 1));

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();
    svg
      .attr('viewBox', [-width / 2, -width / 2, width, width].join(' '))
      .style('font', '11px sans-serif');

    const g = svg.append('g');

    const arcVisible = (d: d3.HierarchyRectangularNode<SunburstNode>) =>
      d.y1 <= 3 && d.y0 >= 1 && d.x1 > d.x0;
    const labelVisible = (d: d3.HierarchyRectangularNode<SunburstNode>) =>
      d.y1 <= 3 && d.y0 >= 1 && (d.y1 - d.y0) * (d.x1 - d.x0) > 0.03;
    const labelTransform = (d: d3.HierarchyRectangularNode<SunburstNode>) => {
      const x = (((d.x0 + d.x1) / 2) * 180) / Math.PI;
      const y = ((d.y0 + d.y1) / 2) * radius;
      return `rotate(${x - 90}) translate(${y},0) rotate(${x < 180 ? 0 : 180})`;
    };

    const path = g
      .append('g')
      .selectAll('path')
      .data(root.descendants().slice(1))
      .join('path')
      .attr('fill', (d) => color(d.data.optimizationPct))
      .attr('fill-opacity', (d) => (arcVisible((d as HierNode).current!) ? 0.9 : 0))
      .attr('pointer-events', (d) => (arcVisible((d as HierNode).current!) ? 'auto' : 'none'))
      .attr('d', (d) => arc((d as HierNode).current!))
      .style('cursor', 'pointer');

    path
      .filter((d) => !!d.children)
      .on('click', (_event, p) => clicked(p as HierNode));

    path
      .on('mousemove', (event: MouseEvent, d) => {
        const bounds = svgEl.getBoundingClientRect();
        setTooltip({
          x: event.clientX - bounds.left,
          y: event.clientY - bounds.top,
          node: d.data,
        });
      })
      .on('mouseleave', () => setTooltip(undefined));

    const label = g
      .append('g')
      .attr('pointer-events', 'none')
      .attr('text-anchor', 'middle')
      .style('user-select', 'none')
      .selectAll('text')
      .data(root.descendants().slice(1))
      .join('text')
      .attr('dy', '0.35em')
      .attr('fill', '#12202e')
      .attr('fill-opacity', (d) => (labelVisible((d as HierNode).current!) ? 1 : 0))
      .attr('transform', (d) => labelTransform((d as HierNode).current!))
      .text((d) => shortLabel(d.data.prefix));

    const parent = g
      .append('circle')
      .datum(root)
      .attr('r', radius)
      .attr('fill', 'none')
      .attr('pointer-events', 'all')
      .style('cursor', 'pointer')
      .on('click', (_event, p) => clicked(p as HierNode));

    const centerLabel = g
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '0.35em')
      .attr('fill', '#12202e')
      .style('font-weight', '600')
      .style('font-size', '13px')
      .text(root.data.name);

    function clicked(p: HierNode) {
      const trail: string[] = [];
      let walk: HierNode | null = p;
      while (walk) {
        trail.unshift(walk.data.name);
        walk = walk.parent as HierNode | null;
      }
      setBreadcrumb(trail);
      setTooltip(undefined);
      centerLabel.text(p.data.name);
      parent.datum((p.parent as HierNode) ?? p);

      root.each((node) => {
        const d = node as HierNode;
        d.target = {
          x0: Math.max(0, Math.min(1, (d.x0 - p.x0) / (p.x1 - p.x0))) * 2 * Math.PI,
          x1: Math.max(0, Math.min(1, (d.x1 - p.x0) / (p.x1 - p.x0))) * 2 * Math.PI,
          y0: Math.max(0, d.y0 - p.depth),
          y1: Math.max(0, d.y1 - p.depth),
        } as d3.HierarchyRectangularNode<SunburstNode>;
      });

      const t = g.transition().duration(650);

      path
        .transition(t as never)
        .tween('data', (d) => {
          const node = d as HierNode;
          const i = d3.interpolate(node.current!, node.target!);
          return (time: number) => {
            node.current = i(time);
          };
        })
        .attr('fill-opacity', (d) => (arcVisible((d as HierNode).target!) ? 0.9 : 0))
        .attr('pointer-events', (d) => (arcVisible((d as HierNode).target!) ? 'auto' : 'none'))
        .attrTween('d', (d) => () => arc((d as HierNode).current!) ?? '');

      label
        .transition(t as never)
        .attr('fill-opacity', (d) => (labelVisible((d as HierNode).target!) ? 1 : 0))
        .attrTween('transform', (d) => () => labelTransform((d as HierNode).current!));
    }

    zoomRef.current = clicked;
  }, [root, radius]);

  function jumpTo(index: number) {
    let node: HierNode = root;
    for (let level = 1; level <= index; level++) {
      const nextName = breadcrumb[level];
      const child = (node.children as HierNode[] | undefined)?.find(
        (c) => c.data.name === nextName,
      );
      if (!child) {
        break;
      }
      node = child;
    }
    zoomRef.current(node);
  }

  return (
    <div className="sunburst-wrap">
      <nav className="breadcrumb">
        {breadcrumb.map((name, index) => (
          <span key={`${name}-${index}`}>
            {index > 0 && <span className="crumb-sep">/</span>}
            <button
              type="button"
              className="crumb"
              onClick={() => jumpTo(index)}
              disabled={index === breadcrumb.length - 1}
            >
              {name}
            </button>
          </span>
        ))}
      </nav>

      <div className="sunburst-stage">
        <svg ref={svgRef} width={width} height={width} role="img" aria-label="Route sunburst" />
        {tooltip && (
          <div className="sunburst-tooltip" style={{ left: tooltip.x + 12, top: tooltip.y + 12 }}>
            <strong>{tooltip.node.prefix}</strong>
            <span>{tooltip.node.optimizationPct}% optimized</span>
            <span>{tooltip.node.avgLatencyMs} ms avg latency</span>
            <span>{tooltip.node.routeCount.toLocaleString()} routes</span>
          </div>
        )}
      </div>

      <div className="legend">
        <span>0%</span>
        <div className="legend-bar" />
        <span>100% optimized</span>
      </div>
    </div>
  );
}

function shortLabel(prefix: string): string {
  const [addr, mask] = prefix.split('/');
  if (!mask) {
    return prefix;
  }
  return `${addr.split('.').slice(0, Number(mask) / 8 + 1).join('.')}/${mask}`;
}

// prefixKey produces a sortable numeric key so sibling blocks appear in
// natural address order (e.g. 8.0.0.0/8 before 23.0.0.0/8).
function prefixKey(prefix: string): number {
  const [addr, mask] = prefix.split('/');
  const octets = addr.split('.').map(Number);
  const base = ((octets[0] * 256 + octets[1]) * 256 + octets[2]) * 256 + octets[3];
  return base + Number(mask) / 64;
}
