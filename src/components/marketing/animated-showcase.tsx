"use client";

import { motion } from "framer-motion";
import { Heart, Users, CalendarDays, MessageCircle } from "lucide-react";

/**
 * Animated product showcase.
 *
 * A scroll-triggered sequence that shows the product flow: pick interests,
 * discover people, join a community, plan a meetup. Each step animates in
 * with a staggered delay, creating a visual narrative of how Tribly works.
 */
export function AnimatedShowcase() {
  const steps = [
    {
      icon: Heart,
      title: "Pick what you love",
      description: "Choose from 50+ interests",
      color: "bg-pink-50 text-pink-700",
    },
    {
      icon: Users,
      title: "Meet your people",
      description: "Discover members who share your interests",
      color: "bg-blue-50 text-blue-700",
    },
    {
      icon: MessageCircle,
      title: "Join a community",
      description: "Connect in a private workspace",
      color: "bg-green-50 text-green-700",
    },
    {
      icon: CalendarDays,
      title: "Plan a meetup",
      description: "Turn online connections into real plans",
      color: "bg-purple-50 text-purple-700",
    },
  ];

  return (
    <div className="relative mx-auto w-full max-w-4xl px-4 py-16">
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step, index) => {
          const Icon = step.icon;
          return (
            <motion.div
              key={step.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{
                duration: 0.6,
                delay: index * 0.15,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="group relative"
            >
              {/* Connector line */}
              {index < steps.length - 1 && (
                <motion.div
                  initial={{ scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  viewport={{ once: true }}
                  transition={{
                    duration: 0.8,
                    delay: index * 0.15 + 0.3,
                    ease: "easeOut",
                  }}
                  className="absolute right-0 top-8 hidden h-0.5 w-full bg-gradient-to-r from-brand-300 to-brand-500 lg:block"
                  style={{ transformOrigin: "left" }}
                />
              )}

              <div className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition group-hover:shadow-lg">
                <motion.div
                  whileHover={{ scale: 1.05, rotate: 5 }}
                  transition={{ type: "spring", stiffness: 400, damping: 17 }}
                  className={`mb-4 inline-flex size-12 items-center justify-center rounded-xl ${step.color}`}
                >
                  <Icon className="size-6" />
                </motion.div>

                <h3 className="text-lg font-semibold text-slate-900">{step.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{step.description}</p>

                {/* Step number */}
                <motion.span
                  initial={{ opacity: 0, scale: 0 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{
                    duration: 0.4,
                    delay: index * 0.15 + 0.5,
                    type: "spring",
                    stiffness: 200,
                  }}
                  className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-brand-500 text-xs font-bold text-white"
                >
                  {index + 1}
                </motion.span>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
