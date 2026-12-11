import {
  animate,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  type HTMLMotionProps,
} from 'motion/react';
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { formatMoney, type Locale } from '../utils/format.ts';

/**
 * 3D perspective tilt card with cursor-following luminous emerald spotlight.
 * Preserves exact existing card background & border colors.
 */
interface TiltSpotlightCardProps {
  children: ReactNode;
  className?: string;
  isDark?: boolean;
}

export function TiltSpotlightCard({
  children,
  className = '',
  isDark = false,
}: TiltSpotlightCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const mouseX = useMotionValue(-200);
  const mouseY = useMotionValue(-200);

  const rotateX = useSpring(rawRotateX, { stiffness: 260, damping: 24 });
  const rotateY = useSpring(rawRotateY, { stiffness: 260, damping: 24 });

  const spotlightColor = isDark
    ? 'rgba(52, 211, 153, 0.13)'
    : 'rgba(5, 150, 105, 0.08)';
  const spotlightBg = useMotionTemplate`radial-gradient(240px circle at ${mouseX}px ${mouseY}px, ${spotlightColor}, transparent 75%)`;

  function handleMouseMove(e: MouseEvent<HTMLDivElement>) {
    if (prefersReducedMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    mouseX.set(px);
    mouseY.set(py);

    const nx = px / rect.width - 0.5;
    const ny = py / rect.height - 0.5;
    rawRotateX.set(-ny * 7);
    rawRotateY.set(nx * 7);
  }

  function handleMouseLeave() {
    rawRotateX.set(0);
    rawRotateY.set(0);
    mouseX.set(-200);
    mouseY.set(-200);
  }

  return (
    <div style={{ perspective: 900 }} className="h-full">
      <motion.div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={
          prefersReducedMotion
            ? undefined
            : {
                rotateX,
                rotateY,
                transformStyle: 'preserve-3d',
              }
        }
        whileHover={prefersReducedMotion ? undefined : { y: -3 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className={`relative overflow-hidden h-full ${className}`}
      >
        {!prefersReducedMotion && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200"
            style={{ background: spotlightBg }}
          />
        )}
        <div className="relative z-10">{children}</div>
      </motion.div>
    </div>
  );
}

/**
 * Animated numeric counter supporting integer counts and DZD centimes.
 */
interface AnimatedCounterProps {
  value: number;
  kind: 'money' | 'integer' | 'signed-integer';
  currency?: string;
  showPlus?: boolean;
  prefix?: string;
  suffix?: string;
}

export function AnimatedCounter({
  value,
  kind,
  currency = 'DZD',
  showPlus = false,
  prefix = '',
  suffix = '',
}: AnimatedCounterProps) {
  const prefersReducedMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(value);
  const prevValueRef = useRef(0);

  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplayValue(value);
      prevValueRef.current = value;
      return;
    }

    const start = prevValueRef.current;
    const controls = animate(start, value, {
      duration: 0.65,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        setDisplayValue(Math.round(latest));
      },
      onComplete: () => {
        setDisplayValue(value);
        prevValueRef.current = value;
      },
    });

    return () => controls.stop();
  }, [value, prefersReducedMotion]);

  if (kind === 'money') {
    return (
      <>
        {prefix}
        {formatMoney(displayValue, currency, showPlus)}
        {suffix}
      </>
    );
  }

  if (kind === 'signed-integer') {
    const sign = displayValue > 0 ? '+' : '';
    return (
      <>
        {prefix}
        {sign}
        {displayValue}
        {suffix}
      </>
    );
  }

  return (
    <>
      {prefix}
      {displayValue}
      {suffix}
    </>
  );
}

/**
 * Viewport scroll-reveal wrapper using compositor properties only.
 */
interface ScrollRevealProps extends HTMLMotionProps<'div'> {
  children: ReactNode;
  delay?: number;
}

export function ScrollReveal({
  children,
  delay = 0,
  className = '',
  ...rest
}: ScrollRevealProps) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.36, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/**
 * Primary action button with subtle hover luminous sweep & tactile press physics.
 */
interface LuminousButtonProps extends HTMLMotionProps<'button'> {
  children: ReactNode;
}

export function LuminousButton({
  children,
  className = '',
  ...props
}: LuminousButtonProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.button
      whileHover={prefersReducedMotion ? undefined : { y: -1 }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.975 }}
      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
      className={`group/btn relative overflow-hidden ${className}`}
      {...props}
    >
      {!prefersReducedMotion && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 -left-full w-2/3 bg-gradient-to-r from-transparent via-white/25 to-transparent -skew-x-12 transition-transform duration-700 group-hover/btn:translate-x-[320%]"
        />
      )}
      <span className="relative z-10 inline-flex items-center justify-center gap-1.5 w-full">
        {children}
      </span>
    </motion.button>
  );
}

/**
 * Shimmering modern skeleton block matching real KPI + chart + table geometry.
 */
export function WorkspaceSkeleton({ locale }: { locale: Locale }) {
  return (
    <div
      className="space-y-6"
      aria-busy="true"
      aria-label={
        locale === 'fr'
          ? 'Chargement du tableau de bord'
          : 'جاري تحميل لوحة التحكم'
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="relative overflow-hidden h-28 bg-white dark:bg-[#0e1715] border border-slate-200/90 dark:border-white/10 rounded-2xl p-5 space-y-3"
          >
            <div className="h-3 w-24 rounded-md bg-slate-200/80 dark:bg-white/10" />
            <div className="h-7 w-36 rounded-lg bg-slate-200 dark:bg-white/15" />
            <div className="h-2.5 w-20 rounded-md bg-slate-100 dark:bg-white/5" />
            <motion.div
              aria-hidden="true"
              animate={{ x: ['-100%', '200%'] }}
              transition={{
                repeat: Infinity,
                duration: 1.5,
                ease: 'linear',
                delay: n * 0.1,
              }}
              className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/50 dark:via-emerald-400/10 to-transparent"
            />
          </div>
        ))}
      </div>

      <div className="relative overflow-hidden h-80 bg-white dark:bg-[#0e1715] border border-slate-200/90 dark:border-white/10 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="h-5 w-52 rounded-lg bg-slate-200 dark:bg-white/15" />
          <div className="h-8 w-40 rounded-xl bg-slate-100 dark:bg-white/10" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
          <div className="h-52 rounded-xl bg-slate-100/80 dark:bg-white/[0.04]" />
          <div className="h-52 rounded-xl bg-emerald-50/40 dark:bg-emerald-950/20" />
        </div>
        <motion.div
          aria-hidden="true"
          animate={{ x: ['-100%', '200%'] }}
          transition={{ repeat: Infinity, duration: 1.7, ease: 'linear' }}
          className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 dark:via-emerald-400/10 to-transparent"
        />
      </div>
    </div>
  );
}
