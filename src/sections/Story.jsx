import { useEffect, useRef, useState } from 'react';
import HoopsScene, { SHOTS, shotDistance } from '../components/HoopsScene.jsx';
import Button from '../components/Button.jsx';
import { workExperiences } from '../constants/index.js';

const INTRO_SHOT = 'ft';

const Logo = ({ src, name }) => {
  const [failed, setFailed] = useState(false);
  return (
    <div className="work-content_logo flex items-center justify-center shrink-0">
      {failed ? (
        <span className="text-white-800 font-bold text-lg">{name.slice(0, 2)}</span>
      ) : (
        <img src={src} alt={`${name} logo`} className="w-full h-full object-contain" onError={() => setFailed(true)} />
      )}
    </div>
  );
};

// Hero + work experience as one scroll story: the court stays pinned while each job
// sends the player to a different spot on the floor.
const Story = () => {
  const [active, setActive] = useState(-1);
  const [inView, setInView] = useState(true);
  const section = useRef();
  const blocks = useRef([]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(Number(e.target.dataset.i))),
      { rootMargin: '-60% 0px -32% 0px' }, // band sits below the pinned court on phones
    );
    blocks.current.forEach((b) => b && io.observe(b));
    const seen = new IntersectionObserver(([e]) => setInView(e.isIntersecting));
    seen.observe(section.current);
    return () => {
      io.disconnect();
      seen.disconnect();
    };
  }, []);

  const shot = active < 0 ? INTRO_SHOT : workExperiences[active].shot;
  const fig = String(active + 2).padStart(2, '0');

  return (
    <section ref={section} id="home" className="relative c-space lg:grid lg:grid-cols-[1.4fr_1fr] lg:gap-10">
      {/* pinned court */}
      <div className="sticky top-[68px] lg:top-0 z-20 h-[44vh] lg:h-screen bg-black-100 lg:bg-transparent lg:pt-16">
        <div className="relative h-full w-full">
          <HoopsScene shot={shot} active={inView} />
          <div className="pointer-events-none absolute inset-x-0 top-3 lg:top-6 flex justify-between font-mono text-[11px] uppercase tracking-[0.2em] text-white-500">
            <span>Fig {fig}</span>
            <span className="text-white-700">{SHOTS[shot].name}</span>
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-3 lg:bottom-10 flex justify-between font-mono text-[11px] uppercase tracking-[0.2em] text-white-500">
            <span>Scroll to shoot</span>
            <span>
              {shotDistance(shot).toFixed(1)} m to rim
            </span>
          </div>
        </div>
      </div>

      {/* scrolling copy */}
      <div className="relative z-10">
        <div
          data-i={-1}
          ref={(el) => (blocks.current[0] = el)}
          className="min-h-[60vh] lg:min-h-screen flex flex-col justify-center gap-4 py-16">
          <p className="sm:text-2xl text-xl font-medium text-white-600">
            Hi, I&apos;m Aiden <span className="waving-hand">✌️</span>
          </p>
          <h1 className="text-gray_gradient xl:text-6xl md:text-5xl text-4xl font-black !leading-tight">
            Building websites, products & shots from anywhere on the floor.
          </h1>
          <p className="text-white-600 max-w-md">
            Scroll through my work. Every stop is a different spot on the court.
          </p>
          <a href="#contact" className="w-fit mt-4">
            <Button name="Let's work together" isBeam containerClass="sm:w-fit w-full sm:min-w-80" />
          </a>
        </div>

        <h2 id="experience" className="head-text scroll-mt-24">
          Work Experience
        </h2>

        {workExperiences.map(({ id, name, pos, duration, title, icon, shot: key }, i) => (
          <article
            key={id}
            data-i={i}
            ref={(el) => (blocks.current[i + 1] = el)}
            className={`min-h-[55vh] lg:min-h-[70vh] flex items-center transition-all duration-700 ease-out ${
              active === i ? 'opacity-100 translate-y-0' : 'opacity-30 translate-y-3'
            }`}>
            <div
              className={`w-full rounded-2xl border p-6 flex gap-5 transition-colors duration-700 ${
                active === i ? 'border-black-500 bg-black-200' : 'border-black-300 bg-black-200/40'
              }`}>
              <Logo src={icon} name={name} />
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white-500 mb-2">
                  {SHOTS[key].name} · {duration}
                </p>
                <p className="font-bold text-white-800 text-lg">{name}</p>
                <p className="text-sm text-white-600 mb-4">{pos}</p>
                <p className="text-white-600 leading-relaxed">{title}</p>
              </div>
            </div>
          </article>
        ))}
        <div className="h-[20vh]" />
      </div>
    </section>
  );
};

export default Story;
