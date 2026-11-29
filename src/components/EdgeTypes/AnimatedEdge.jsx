import { getSmoothStepPath } from '@xyflow/react'

export default function AnimatedEdge({
  id, sourceX, sourceY, targetX, targetY,
  sourcePosition, targetPosition, data, markerEnd,
}) {
  const isCyclic = data?.cyclic || false
  const isImpact = data?.impact || false
  const isDimmed = data?.dimmed || false
  const color = isImpact
    ? 'var(--status-warning)'
    : isCyclic
      ? 'var(--edge-cyclic)'
      : 'var(--edge-default)'

  const [edgePath] = getSmoothStepPath({
    sourceX, sourceY, sourcePosition,
    targetX, targetY, targetPosition,
    borderRadius: 6,
  })

  return (
    <path
      id={id}
      d={edgePath}
      fill="none"
      stroke={color}
      strokeWidth={isImpact ? 2 : isCyclic ? 1.8 : 1.4}
      opacity={isDimmed ? 0.16 : 1}
      strokeLinecap="round"
      markerEnd={markerEnd}
    />
  )
}
