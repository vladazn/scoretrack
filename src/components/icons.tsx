/**
 * Pencil-sketch icons.
 *
 * Every path is deliberately slightly off: the long edges bow, corners
 * overshoot, circles are drawn as four uneven arcs. Nothing is a perfect
 * primitive, which is what makes them read as drawn by hand rather than
 * snapped to a grid. They stroke in `currentColor`, so they pick up whatever
 * the surrounding text colour is, hover states included.
 */

type IconProps = {
  size?: number;
  className?: string;
  /** Heavier reads better on small, busy backgrounds. */
  weight?: number;
};

function Sketch({
  size = 20,
  className,
  weight = 1.7,
  children,
}: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {children}
    </svg>
  );
}

/** A pencil on the diagonal, shavings-sharp at the bottom left. */
export function PencilIcon(props: IconProps) {
  return (
    <Sketch {...props}>
      <path d="M16.8 3.5 Q18.9 1.9 20.6 3.7 Q22.1 5.5 20.5 7.4 Q14.1 13.9 7.7 20.3 Q7.5 20.5 7.1 20.6 L3.1 21.9 Q2.6 22 2.7 21.4 L4 17.4 Q4.1 17 4.4 16.8 Q10.6 10.1 16.8 3.5 Z" />
      <path d="M3.9 17.6 Q5.7 18 6.7 19.1 Q7.5 20 7.6 20.5" />
      <path d="M15.2 5.3 Q17.5 6.4 18.9 8.8" />
    </Sketch>
  );
}

/** A tipping-bin with a wobbly lid and two ribs down the belly. */
export function TrashIcon(props: IconProps) {
  return (
    <Sketch {...props}>
      <path d="M3.8 6.6 Q11.9 5.3 20.2 6.9" />
      <path d="M9.2 6.2 Q9.3 3.6 12 3.5 Q14.7 3.6 14.9 6.4" />
      <path d="M5.8 7.5 Q6.3 15.3 6.9 19.9 Q7.1 21.3 8.5 21.4 L15.4 21.4 Q16.8 21.3 17.1 19.9 Q17.7 15.3 18.3 7.7" />
      <path d="M10.1 10.5 Q10.4 14.6 10.5 18.2" />
      <path d="M14 10.4 Q13.7 14.6 13.5 18.2" />
    </Sketch>
  );
}

/** A box camera with a lopsided lens and a dot of a flash. */
export function CameraIcon(props: IconProps) {
  return (
    <Sketch {...props}>
      <path d="M2.9 9.2 Q2.8 7.6 4.3 7.5 L7.5 7.4 Q8.2 7.4 8.6 6.8 L9.6 5.2 Q10 4.6 10.7 4.6 L13.5 4.6 Q14.2 4.6 14.6 5.2 L15.7 6.9 Q16.1 7.4 16.8 7.5 L19.8 7.6 Q21.2 7.7 21.1 9.2 L20.7 18.4 Q20.6 19.8 19.1 19.8 L4.6 19.7 Q3.1 19.6 3.1 18.1 Z" />
      <path d="M12 9.7 Q15.2 9.9 15.3 12.9 Q15.1 16 12 16.1 Q8.9 15.9 8.8 12.9 Q9 9.9 12 9.7 Z" />
      <path d="M10.7 11.7 Q11.3 11 12.3 11" />
      <path d="M17.9 10.2 L18.8 10.2" />
    </Sketch>
  );
}

/** A grinning face, drawn in one scruffy loop. */
export function SmileyIcon(props: IconProps) {
  return (
    <Sketch {...props}>
      <path d="M12 3.4 Q20.3 3.7 20.6 12 Q20.2 20.4 12 20.6 Q3.8 20.3 3.4 12 Q3.8 3.6 12 3.4 Z" />
      <path d="M9 9.7 L9.1 10.7" />
      <path d="M15 9.7 L15.1 10.7" />
      <path d="M8.2 14.1 Q12 17.7 15.9 13.9" />
    </Sketch>
  );
}

/** Two strokes that miss the centre slightly, like a biro cross. */
export function PlusIcon(props: IconProps) {
  return (
    <Sketch {...props}>
      <path d="M12.1 4.5 Q12.4 11.9 12 19.5" />
      <path d="M4.5 11.9 Q11.9 12.4 19.5 12" />
    </Sketch>
  );
}

/** A looping arrow back to the left — undo. */
export function UndoIcon(props: IconProps) {
  return (
    <Sketch {...props}>
      <path d="M20.3 18.2 Q21 9.7 12.7 8.9 L5 8.8" />
      <path d="M8.9 5 L4.7 8.8 L8.9 12.6" />
    </Sketch>
  );
}

/**
 * A loop most of the way round with an arrowhead where it breaks — turn a
 * quarter clockwise. Mirror it with `scaleX(-1)` for the other direction.
 */
export function RotateIcon(props: IconProps) {
  return (
    <Sketch {...props}>
      <path d="M18.9 8.4 Q16.6 3.8 11.3 4.4 Q4.5 5.1 4.3 11.9 Q4.3 18.6 11.3 19.6 Q16.5 20 18.7 16.3" />
      <path d="M14 8 L19.3 8.6 L20 3.7" />
    </Sketch>
  );
}

/** A crossed-out circle for cancel / remove. */
export function CloseIcon(props: IconProps) {
  return (
    <Sketch {...props}>
      <path d="M6.2 6 Q12.1 12.1 18.1 18.2" />
      <path d="M18.1 6 Q11.9 12 6 18.1" />
    </Sketch>
  );
}
