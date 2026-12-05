import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface TiltJobCardProps {
  children: React.ReactNode;
  index?: number;
  className?: string;
}

export function TiltJobCard({ children, index = 0, className = '' }: TiltJobCardProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{
        duration: 0.45,
        delay: Math.min(index * 0.07, 0.28),
        ease: [0.16, 1, 0.3, 1],
      }}
      whileHover={prefersReducedMotion ? undefined : { x: -2, y: -2 }}
      className={`brutal-card brutal-card-hover rounded-2xl ${className}`}
    >
      {children}
    </motion.div>
  );
}
