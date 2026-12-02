import { useEffect, useRef, useState } from 'react';
import HoopsScene, { SHOTS, shotDistance } from '../components/HoopsScene.jsx';
import Button from '../components/Button.jsx';
import { hoopsAudio } from '../components/hoopsAudio.js';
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

const hudButton =
  'pointer-events-auto rounded-full border border-white/15 bg-black-200/85 px-3.5 py-1.5 text-xs font-medium text-white-700 transition-colors hover:border-white/35 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f28a3c]';

// Hero + work experience as one scroll story: the court stays pinned while each job
// sends the player to a different spot on the floor. "Take a shot" hands you the ball.
const Story = () => {
  const [active, setActive] = useState(-1);
  const [inView, setInView] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [sound, setSound] = useState(false);
  const [stats, setStats] = useState({ makes: 0, shots: 0, streak: 0 });
  const [lastCall, setLastCall] = useState('');
  const section = useRef();
  const blocks = useRef([]);
  const inViewRef = useRef(true);

  // Shared with the 3D scene every frame, so it lives in a ref rather than state.
  const game = useRef({ playing: false, down: false, downAt: 0, upAt: 0, pressId: 0, onEvent: null });
  game.current.onEvent = (ev) => {
    if (ev.type === 'release') setLastCall(ev.label);
    if (ev.type === 'result')
      setStats((s) => ({ makes: s.makes + (ev.make ? 1 : 0), shots: s.shots + 1, streak: ev.make ? s.streak + 1 : 0 }));
  };

  const press = () => {
    const g = game.current;
    if (g.down) return;
    g.down = true;
    g.downAt = performance.now();
    g.pressId += 1;
  };
  const release = () => {
    const g = game.current;
    if (!g.down) return;
    g.down = false;
    g.upAt = performance.now();
  };

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(Number(e.target.dataset.i))),
      { rootMargin: '-60% 0px -32% 0px' }, // band sits below the pinned court on phones
    );
    blocks.current.forEach((b) => b && io.observe(b));
    const seen = new IntersectionObserver(([e]) => {
      setInView(e.isIntersecting);
      inViewRef.current = e.isIntersecting;
    });
    seen.observe(section.current);
    return () => {
      io.disconnect();
      seen.disconnect();
    };
  }, []);

  // Keyboard and release handling while the game is on.
  useEffect(() => {
    game.current.playing = playing;
    if (!playing) {
      release();
      return undefined;
    }
    const typing = (e) => e.target.closest?.('input, textarea, select, [contenteditable="true"]');
    const onKeyDown = (e) => {
      if (e.code === 'Escape') {
        setPlaying(false);
        return;
      }
      if (e.code !== 'Space' || typing(e) || !inViewRef.current) return;
      e.preventDefault();
      if (!e.repeat) press();
    };
    const onKeyUp = (e) => {
      if (e.code !== 'Space' || typing(e)) return;
      e.preventDefault();
      release();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', release);
    };
  }, [playing]);

  // Press and hold anywhere on the court (not on the copy, cards or buttons).
  const onPointerDown = (e) => {
    if (!playing || e.button !== 0) return;
    if (e.target.closest('a, button, [data-noshoot]')) return;
    e.preventDefault();
    press();
  };

  const startPlaying = (e, i) => {
    e.currentTarget.blur(); // so Space shoots instead of re-pressing this button
    if (i !== undefined) setActive(i);
    setPlaying(true);
  };
  const stopPlaying = (e) => {
    e?.currentTarget.blur();
    setPlaying(false);
  };
  const toggleSound = (e) => {
    e.currentTarget.blur();
    hoopsAudio.setEnabled(!sound);
    setSound(!sound);
  };

  const shot = active < 0 ? INTRO_SHOT : workExperiences[active].shot;
  const fig = String(active + 2).padStart(2, '0');
  const pct = stats.shots ? Math.round((100 * stats.makes) / stats.shots) : 0;

  return (
    <section ref={section} id="home" className={`relative overflow-x-clip ${playing ? 'select-none' : ''}`} onPointerDown={onPointerDown}>
      {/* pinned court: full width, copy scrolls over it on desktop */}
      <div
        className="sticky top-[68px] lg:top-0 z-20 lg:z-0 h-[44vh] lg:h-screen bg-black-100 lg:bg-transparent"
        style={{ touchAction: playing ? 'none' : 'auto', WebkitTouchCallout: 'none' }}>
        <HoopsScene shot={shot} active={inView} eventSource={section} game={game} playing={playing} />
        <div className="pointer-events-none absolute inset-x-0 top-3 lg:top-24 max-w-7xl mx-auto c-space flex justify-between font-mono text-[11px] uppercase tracking-[0.2em] text-white-500">
          <span>Fig {fig}</span>
          <span className="text-white-700">{SHOTS[shot].name}</span>
        </div>

        {playing ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 lg:bottom-8 max-w-7xl mx-auto c-space flex items-end justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={hudButton} onClick={stopPlaying}>
                Stop playing
              </button>
              <button type="button" className={hudButton} onClick={toggleSound} aria-pressed={sound}>
                {sound ? 'Sound on' : 'Sound off'}
              </button>
              <span className="text-xs text-white-600 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
                <span className="hidden lg:inline">Hold Space and let go at the top of the jump. Scroll to change spots.</span>
                <span className="lg:hidden">Hold the court and let go at the top of the jump.</span>
              </span>
            </div>
            <div className="shrink-0 text-right text-white-700 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
              <p className="text-lg font-semibold leading-none text-white-800">
                {stats.makes}/{stats.shots}
                <span className="ml-1.5 text-xs font-normal text-white-500">{stats.shots ? `${pct}%` : 'made'}</span>
              </p>
              <p className="mt-1 text-xs text-[#f28a3c]">{stats.streak >= 2 ? `${stats.streak} in a row` : ' '}</p>
            </div>
            <span className="sr-only" aria-live="polite">
              {lastCall}
            </span>
          </div>
        ) : (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 lg:bottom-10 max-w-7xl mx-auto c-space flex justify-between font-mono text-[11px] uppercase tracking-[0.2em] text-white-500">
            <span>Scroll to shoot</span>
            <span>{shotDistance(shot).toFixed(1)} m to rim</span>
          </div>
        )}
      </div>

      {/* scrolling copy, overlaid on the right of the court on desktop */}
      <div className="relative z-10 max-w-7xl mx-auto c-space lg:-mt-[100vh] lg:pointer-events-none">
        <div data-noshoot className="lg:ml-auto lg:w-[44%] lg:pointer-events-auto">
          <div
            data-i={-1}
            ref={(el) => (blocks.current[0] = el)}
            className="relative isolate min-h-[60vh] lg:min-h-screen flex flex-col justify-center gap-4 py-16">
            {/* soft pool of darkness behind the intro so it reads over the lit court edge */}
            <div
              aria-hidden
              className="pointer-events-none absolute -inset-x-20 inset-y-[18%] -z-10 hidden lg:block rounded-full blur-2xl bg-[radial-gradient(ellipse_at_center,rgba(1,1,3,0.85)_0%,rgba(1,1,3,0.6)_45%,transparent_72%)]"
            />
            <p className="sm:text-2xl text-xl font-medium text-white-600">
              Hi, I&apos;m Aiden <span className="waving-hand">✌️</span>
            </p>
            <h1 className="text-gray_gradient xl:text-[3.4rem] md:text-5xl text-4xl font-black !leading-tight drop-shadow-[0_2px_14px_rgba(0,0,0,0.7)]">
              Building websites, products & shots from anywhere on the floor.
            </h1>
            <p className="text-white-600 max-w-md">
              Scroll through my work. Every stop is a different spot on the court, and you can take the shot yourself.
            </p>
            <div className="mt-4 flex flex-col sm:flex-row gap-3">
              <a href="#contact" className="w-full sm:w-fit">
                <Button name="Let's work together" isBeam containerClass="sm:w-fit w-full px-5 whitespace-nowrap" />
              </a>
              <button
                type="button"
                onClick={(e) => (playing ? stopPlaying(e) : startPlaying(e))}
                className="flex items-center justify-center gap-3 whitespace-nowrap rounded-md border border-black-500 bg-black-200/70 px-5 py-3 text-white-800 transition-colors hover:border-[#f28a3c] active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f28a3c]">
                <span className="h-3 w-3 rounded-full bg-[#e8742a] shadow-[0_0_10px_#e8742a]" aria-hidden />
                {playing ? 'Stop playing' : 'Take a shot'}
              </button>
            </div>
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
                  active === i ? 'border-black-500 bg-black-200/75 backdrop-blur-md' : 'border-black-300 bg-black-200/30 backdrop-blur-sm'
                }`}>
                <Logo src={icon} name={name} />
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white-500 mb-2">
                    {SHOTS[key].name} · {duration}
                  </p>
                  <p className="font-bold text-white-800 text-lg">{name}</p>
                  <p className="text-sm text-white-600 mb-4">{pos}</p>
                  <p className="text-white-600 leading-relaxed">{title}</p>
                  {playing && active === i ? (
                    <p className="mt-4 text-sm text-[#f28a3c]">You&apos;re shooting from here.</p>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => startPlaying(e, i)}
                      className="mt-4 inline-flex items-center gap-2 text-sm text-white-600 transition-colors hover:text-[#f28a3c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f28a3c] rounded">
                      <span className="h-2 w-2 rounded-full bg-[#e8742a]" aria-hidden />
                      Shoot from the {SHOTS[key].name.toLowerCase()}
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
          <div className="h-[20vh]" />
        </div>
      </div>
    </section>
  );
};

export default Story;
