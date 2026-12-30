import React from "react";

interface AnimatedTextProps {
  text: string;
  className?: string;
  delay?: number;
}

/**
 * Zero-JS staggered word reveal powered by CSS transforms (matches power4.out).
 */
const AnimatedText: React.FC<AnimatedTextProps> = React.memo(
  ({ text, className = "", delay = 0 }) => {
    const words = text.split(" ");

    return (
      <span className={`inline-flex flex-wrap gap-x-[0.25em] ${className}`}>
        {words.map((word, index) => (
          <span key={index} className="overflow-hidden inline-flex">
            <span
              className="word-inner animate-word-reveal inline-block"
              style={{ animationDelay: `${delay + index * 0.05}s` }}
            >
              {word}
            </span>
          </span>
        ))}
      </span>
    );
  },
);

AnimatedText.displayName = "AnimatedText";

export default AnimatedText;
