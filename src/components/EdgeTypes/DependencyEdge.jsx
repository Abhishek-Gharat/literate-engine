import { getSmoothStepPath } from '@xyflow/react'

export default function DependencyEdge({
  id, sourceX, sourceY, targetX, targetY,
  sourcePosition, targetPosition, data, markerEnd,
}) {
  const cyclic = Boolean(data?.cyclic)
  const proposed = Boolean(data?.proposed)
  const dimmed = Boolean(data?.dimmed)
  const highlighted = Boolean(data?.impact)
  const color = proposed
    ? 'var(--edge-proposed)'
    : cyclic
      ? 'var(--edge-cyclic)'
      : highlighted
        ? 'var(--edge-hot)'
        : 'var(--edge-default)'

  const [path] = getSmoothStepPath({
    sourceX, sourceY, sourcePosition,
    targetX, targetY, targetPosition,
    borderRadius: 6,
  })

  return (
    <path
      id={id}
      className="rv-edge-path"
      {...(data?.rerouted ? { 'data-rerouted': 'true' } : {})}
      {...(proposed ? { 'data-proposed': 'true' } : {})}
      d={path}
      fill="none"
      stroke={color}
      strokeWidth={proposed ? 2.2 : highlighted ? 2.6 : cyclic ? 2.1 : 1.8}
      strokeDasharray={proposed ? '5 4' : undefined}
      opacity={dimmed ? 0.22 : 1}
      strokeLinecap="round"
      markerEnd={markerEnd}
    >
      {data?.rerouted && (
        <title>{`Aggregated dependency${data.aggregate ? ` (${data.aggregate} links)` : ''}: ${data.originalSource} → ${data.originalTarget}`}</title>
      )}
    </path>
  )
}
