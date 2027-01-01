import { useEffect, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import { BookOpen, Calendar, Clock, Coffee, HeartPulse, Mail } from 'lucide-react';

/** One policy topic per face. `turn` is the rotation that brings that face to the front. */
export const TOPICS = [
  { label: 'Leave', fact: '20 paid days a year', query: 'How many leave days do I get?', icon: Calendar, color: 'var(--color-tang)', place: 'rotateY(0deg)', turn: [0, 0] },
  { label: 'Hours', fact: '9 AM to 6 PM', query: 'What are the working hours?', icon: Clock, color: 'var(--color-sun)', place: 'rotateY(90deg)', turn: [0, -90] },
  { label: 'Health', fact: 'Covered from day one', query: 'What health benefits do I have?', icon: HeartPulse, color: 'var(--color-rose)', place: 'rotateY(180deg)', turn: [0, -180] },
  { label: 'Onboarding', fact: 'Five steps', query: 'Explain the onboarding process', icon: BookOpen, color: '#8fdcd6', place: 'rotateY(-90deg)', turn: [0, 90] },
  { label: 'Perks', fact: 'Friday team lunch', query: 'What office perks are there?', icon: Coffee, color: '#fff', place: 'rotateX(90deg)', turn: [-90, 0] },
  { label: 'Contact HR', fact: 'Fourth floor desk', query: 'How do I contact HR?', icon: Mail, color: '#a9d4ff', place: 'rotateX(-90deg)', turn: [90, 0] }
];

/** The V Cube. It turns to a new topic every few seconds and leans towards the pointer. */
export function Cube({ size, face, onFace }: { size: string; face: number; onFace?: (face: number) => void }) {
  const [lean, setLean] = useState([0, 0]);
  const [x, y] = TOPICS[face].turn;
  const auto = !!onFace;

  useEffect(() => {
    if (!onFace || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setTimeout(() => onFace((face + 1) % TOPICS.length), 3200);
    return () => clearTimeout(timer);
  }, [face, onFace]);

  const follow = (event: PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    setLean([(0.5 - (event.clientY - box.top) / box.height) * 30, ((event.clientX - box.left) / box.width - 0.5) * 40]);
  };

  return (
    <div style={{ '--size': size } as CSSProperties} className="flex flex-col items-center" aria-hidden onPointerMove={follow} onPointerLeave={() => setLean([0, 0])}>
      <div className={auto ? 'cube-float' : ''}>
        <div className="cube-stage">
          <div className="cube" style={{ transform: `rotateX(${-16 + lean[0]}deg) rotateY(${-24 + lean[1]}deg) rotateX(${x}deg) rotateY(${y}deg)` }}>
            {TOPICS.map(({ label, fact, icon: Icon, color, place }) => (
              <div key={label} className="cube-face" style={{ background: color, transform: `${place} translateZ(calc(var(--size) / 2))` }}>
                <Icon style={{ width: '30%', height: '30%' }} strokeWidth={1.8} />
                <div>
                  <p className="font-display font-bold leading-none tracking-tight" style={{ fontSize: 'calc(var(--size) * 0.125)' }}>{label}</p>
                  <p className="mt-2 font-medium" style={{ fontSize: 'calc(var(--size) * 0.062)' }}>{fact}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="cube-shadow mt-[calc(var(--size)*0.28)] h-5 w-[calc(var(--size)*0.9)] rounded-[50%] bg-ink opacity-20 blur-md" />
    </div>
  );
}

/** Small spinning cube shown while an answer is on its way. */
export function CubeLoader() {
  return (
    <div style={{ '--size': '2.1rem' } as CSSProperties} className="cube-stage" aria-hidden>
      <div className="cube cube-spin">
        {TOPICS.map(({ label, color, place }) => (
          <div key={label} className="cube-face" style={{ background: color, borderWidth: 2, transform: `${place} translateZ(calc(var(--size) / 2))` }} />
        ))}
      </div>
    </div>
  );
}
