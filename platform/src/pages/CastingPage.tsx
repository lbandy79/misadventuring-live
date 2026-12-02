/**
 * CastingPage — /casting
 *
 * Public casting call for Soggy Bottom Pirates in its West Marches format:
 * one shared world (the Milky Bowl), small rotating crews of local Orlando
 * actors. The application itself is a Google Form, embedded below with a
 * new-tab fallback for anyone whose browser blocks third-party frames.
 *
 * The iframe is cross-origin, so its real height can't be measured. The
 * height in index.css (.casting-form-frame) is sized to the 15-question form
 * so it never scrolls inside the page; if questions are added to the form,
 * bump those values.
 */

import { useEffect, useState } from 'react';
import { Doodle } from '../components/Doodle';

const FORM_PUBLIC_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSd37176XdUWrnHB3uaH9KbaU-AS2CCJGq7NxOg4pcVih1yV2g/viewform';
const FORM_EMBED_URL = `${FORM_PUBLIC_URL}?embedded=true`;

export default function CastingPage() {
  const [loaded, setLoaded] = useState(false);

  // Tab title for in-app navigation. Link previews come from the build-time
  // dist/casting.html (routeMetaPages in platform/vite.config.ts): same title.
  useEffect(() => {
    const previous = document.title;
    document.title = 'Casting Call: Soggy Bottom Pirates | The Misadventuring Party';
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <section className="page-card casting-page" aria-labelledby="casting-title">
      <Doodle name="shipwreck" top="-28px" right="-24px" rotation={10} opacity={0.5} width="120px" />

      <p className="typewriter-label casting-eyebrow">Casting call · Orlando</p>
      <h1 id="casting-title">Join the crew of Soggy Bottom Pirates</h1>

      <div className="casting-intro">
        <p>
          Soggy Bottom Pirates is setting sail again, and this time the whole
          map is up for grabs. We're running it West Marches style: one shared
          world, the Milky Bowl, and small rotating crews who head out, get
          into trouble, and come back with stories (and usually fewer boats).
        </p>
        <p>
          That means lots of seats at the table. We're looking for local
          Orlando performers who love to play, love to make their scene
          partners look good, and don't mind being filmed while a die ruins
          their plans. No pirate experience required. Rules knowledge is a
          bonus, not a must.
        </p>
        <p>
          Fill out the form below and we'll be in touch. It takes about five
          minutes.
        </p>
      </div>

      <p className="casting-fallback">
        Form not showing up, or rather fill it out full screen?
      </p>
      <p className="casting-fallback-action">
        <a href={FORM_PUBLIC_URL} target="_blank" rel="noopener noreferrer" className="btn-secondary">
          Open the form in a new tab
          <span className="visually-hidden"> (opens in a new tab)</span>
        </a>
      </p>

      <div className="casting-form-wrap">
        {!loaded && (
          <p className="casting-form-loading" role="status">
            Loading the application form…
          </p>
        )}
        <iframe
          src={FORM_EMBED_URL}
          title="Soggy Bottom Pirates casting application form"
          className="casting-form-frame"
          loading="lazy"
          onLoad={() => setLoaded(true)}
        >
          Loading…
        </iframe>
      </div>
    </section>
  );
}
