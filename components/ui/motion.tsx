"use client";

import { useEffect } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useTransform,
  type HTMLMotionProps,
  type Transition,
  type Variants,
} from "framer-motion";

/** Shared timing so every surface in the app moves the same way. */
export const spring: Transition = { type: "spring", stiffness: 420, damping: 34 };
export const softSpring: Transition = { type: "spring", stiffness: 260, damping: 30 };
export const ease: Transition = { duration: 0.18, ease: "easeOut" };

/** Gentle fade (+ tiny rise) for blocks that appear after data arrives. */
export function FadeIn({
  children,
  delay = 0,
  y = 4,
  className,
  ...rest
}: HTMLMotionProps<"div"> & { delay?: number; y?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut", delay }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

const listContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.025, delayChildren: 0.02 } },
};

const listItem: Variants = {
  hidden: { opacity: 0, y: 4 },
  show: { opacity: 1, y: 0, transition: { duration: 0.18, ease: "easeOut" } },
};

/** <tbody> whose rows ease in one after another. Pair with <MotionTr>. */
export function MotionTBody(props: HTMLMotionProps<"tbody">) {
  return <motion.tbody variants={listContainer} initial="hidden" animate="show" {...props} />;
}

export function MotionTr(props: HTMLMotionProps<"tr">) {
  return <motion.tr variants={listItem} {...props} />;
}

/** Generic staggered list container / item for non-table lists. */
export function MotionList(props: HTMLMotionProps<"ul">) {
  return <motion.ul variants={listContainer} initial="hidden" animate="show" {...props} />;
}

export function MotionLi(props: HTMLMotionProps<"li">) {
  return <motion.li variants={listItem} {...props} />;
}

/**
 * Number that counts toward its new value instead of jumping. Pass `from={0}`
 * for a count-up on first paint; omit it to only animate later changes.
 */
export function AnimatedNumber({
  value,
  from,
  className,
}: {
  value: number;
  from?: number;
  className?: string;
}) {
  const motionValue = useMotionValue(from ?? value);
  const text = useTransform(motionValue, (v) => Math.round(v).toLocaleString());

  useEffect(() => {
    const controls = animate(motionValue, value, { duration: 0.6, ease: "easeOut" });
    return () => controls.stop();
  }, [value, motionValue]);

  return <motion.span className={className}>{text}</motion.span>;
}
