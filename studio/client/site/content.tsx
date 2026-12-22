import { useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { iconChoices, paths, technologies, type IconName } from '../../../src/icons.ts';
import { translation, resolveLocale, seoText } from '../../../src/site/content.ts';
import type { Visibility, Seo } from '../../../src/site/schema.ts';
import {
  useStudio,
  Field,
  Upload,
  Heading,
  RowActions,
  reorder,
  Switch,
  Add,
  SiteIcon,
  Tool,
  GlyphIcon,
} from './ui.tsx';
import type { Glyph } from '../dom.ts';
import type { Messages } from '../language.ts';

export const pages = {
  start: 'user',
  sections: 'list',
  career: 'history',
  tech: 'code',
  about: 'draft',
  training: 'book',
  spoken: 'globe',
  contact: 'mail',
  brand: 'photo',
  player: 'music',
  labels: 'edit',
  seo: 'search',
} as const;
export type Panel = keyof typeof pages;
export const sectionFor: Record<Panel, string> = {
  start: 'home',
  sections: 'home',
  career: 'experience',
  tech: 'tech',
  about: 'about',
  training: 'about',
  spoken: 'about',
  contact: 'contact',
  brand: 'home',
  player: 'home',
  labels: 'home',
  seo: 'home',
};
function Words({ keys }: { keys: string[] }) {
  const { site, lang, change, ui, t } = useStudio();
  const headings: Record<string, string> = {
    role: t.role,
    intro: t.summary,
    location: t.location,
    bio: t.bio,
    invitation: t.description,
    conversation: t.title,
    network: t.name,
    contactAction: t.cta,
    language: t.language,
  };
  return (
    <>
      {keys.map((key) => {
        const label = headings[key] || site.texts[ui][key] || key;
        const rows = key === 'intro' || key === 'bio' ? 6 : key === 'invitation' ? 3 : undefined;
        return (
          <Field
            key={key}
            label={label}
            value={site.texts[lang][key]}
            language={lang}
            rows={rows}
            max={rows ? 10000 : 240}
            set={(v) =>
              change((s) => {
                s.texts[lang][key] = v;
              }, lang + key)
            }
          />
        );
      })}
    </>
  );
}
function Visible({ id }: { id: Visibility }) {
  const { site, change, t } = useStudio();
  return (
    <Switch
      checked={!site.hidden.includes(id)}
      label={t.show}
      onChange={(checked) =>
        change((s) => {
          s.hidden = checked ? s.hidden.filter((k) => k !== id) : [...s.hidden, id];
        })
      }
    />
  );
}
function Intro() {
  const { site, change, t, lang } = useStudio();
  const resume = site.seo[lang].resume;
  return (
    <>
      <Heading shared>{t.name}</Heading>
      <Field
        label={t.name}
        value={site.name}
        set={(v) =>
          change((s) => {
            s.name = v;
          }, 'name')
        }
      />
      <Heading>{t.start}</Heading>
      <Words keys={['role', 'intro', 'location', 'contactAction', 'cvAction', 'printCv']} />
      <details class="group">
        <summary>{t.resume}</summary>
        <Visible id="resume" />
        <Field
          optional
          code
          label={t.url}
          type={resume.startsWith('/media/') ? 'text' : 'url'}
          max={1024}
          value={resume}
          set={(v) =>
            change((s) => {
              s.seo[lang].resume = v;
            }, lang + 'resume')
          }
          hint={t.fileHint}
        />
        <Upload
          pdf
          label={t.resume}
          value={resume}
          set={(v) =>
            change((s) => {
              s.seo[lang].resume = v;
            })
          }
        />
      </details>
      <details class="group">
        <summary>{t.zone}</summary>
        <Field
          label={t.zone}
          code
          value={site.timezone}
          list="zones"
          set={(v) =>
            change((s) => {
              s.timezone = v;
            }, 'timezone')
          }
        />
        <datalist id="zones">
          {Intl.supportedValuesOf('timeZone').map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
        <Words keys={['timeLabel']} />
      </details>
    </>
  );
}
function Order({ go }: { go: (s: string) => void }) {
  const { site, change, t, lang } = useStudio();
  return (
    <>
      <Heading shared>{t.sections}</Heading>
      {site.sections.map((item, i) => (
        <div class="order" key={item}>
          <div>
            <button class="jump" type="button" onClick={() => go(item)}>
              <GlyphIcon name="eye" />
              {site.texts[lang][item]}
            </button>
            <RowActions
              count={site.sections.length}
              index={i}
              label={site.texts[lang][item]}
              move={(j) => change((s) => reorder(s.sections, i, j))}
            />
          </div>
          <Visible id={item} />
        </div>
      ))}
      <Heading>{t.labels}</Heading>
      <Words
        keys={[
          'home',
          ...site.sections,
          'viewMore',
          'listSearch',
          'listEmpty',
          'listAll',
          'listReset',
          'listTags',
          'listTech',
        ]}
      />
      <a class="add" href="/">
        <GlyphIcon name="library" />
        {t.library} · {t.blog} & {t.portfolio}
      </a>
    </>
  );
}
type Collection = 'jobs' | 'schools' | 'languages' | 'stack';
function ListRow({
  group,
  index,
  name,
  children,
  pending = false,
}: {
  group: Collection;
  index: number;
  name: string;
  children: ComponentChildren;
  pending?: boolean;
}) {
  const { site, t, change } = useStudio();
  const dialog = useRef<HTMLDialogElement>(null);
  const expanded = useRef(index === 0 || !name);
  return (
    <div class="list-row">
      <details open={expanded.current}>
        <summary>
          <strong>{name || t.untitled}</strong>
          {pending && <small>{t.fallback}</small>}
        </summary>
        {children}
      </details>
      <RowActions
        index={index}
        count={site[group].length}
        label={name || t.untitled}
        move={(j) => change((s) => reorder<unknown>(s[group], index, j))}
        remove={() => dialog.current?.showModal()}
      />
      <dialog ref={dialog} aria-label={t.remove}>
        <form method="dialog">
          <h2>
            {t.remove} · {name || t.untitled}?
          </h2>
          <div class="dialog-actions">
            <button class="simple" autoFocus value="no">
              {t.cancel}
            </button>
            <button
              class="primary danger"
              value="yes"
              onClick={() => {
                dialog.current?.close();
                change((s) => s[group].splice(index, 1));
              }}
            >
              {t.remove}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
function Career() {
  const { site, change, lang, t } = useStudio();
  return (
    <>
      <Visible id="experience" />
      <Heading>{t.career}</Heading>
      <Words keys={['experience']} />
      {site.jobs.map((job, i) => {
        const content = translation(job.values, lang);
        const k = 'job' + i;
        function update(key: 'title' | 'summary' | 'details', value: string) {
          change(
            (s) => {
              const job = s.jobs[i];
              const localized = (job.values[lang] ??= structuredClone(
                translation(job.values, lang),
              ));
              if (key === 'details') localized.details = value ? value.split('\n') : [];
              else localized[key] = value;
            },
            k + key + lang,
          );
        }
        return (
          <ListRow key={i} name={job.company} group="jobs" index={i} pending={!job.values[lang]}>
            <Heading shared>{t.company}</Heading>
            <Field
              label={t.company}
              value={job.company}
              set={(v) =>
                change((s) => {
                  s.jobs[i].company = v;
                }, k + 'company')
              }
            />
            <div class="pair">
              <Field
                label={t.from}
                optional={job.end === null}
                type="month"
                value={job.start}
                set={(v) =>
                  change((s) => {
                    s.jobs[i].start = v;
                  }, k + 'start')
                }
              />
              {job.end !== null && (
                <Field
                  label={t.to}
                  type="month"
                  value={job.end}
                  set={(v) =>
                    change((s) => {
                      s.jobs[i].end = v;
                    }, k + 'end')
                  }
                />
              )}
            </div>
            <Switch
              label={t.current}
              checked={Boolean(job.start && job.end === null)}
              onChange={(now) =>
                change((s) => {
                  const month = new Date().toISOString().slice(0, 7);
                  if (now && !s.jobs[i].start) s.jobs[i].start = month;
                  s.jobs[i].end = now ? null : month;
                })
              }
            />
            <Field
              label={t.tech}
              optional
              max={1200}
              rows={2}
              value={job.tech.join(',')}
              set={(v) =>
                change((s) => {
                  s.jobs[i].tech = v ? v.split(',') : [];
                }, k + 'stack')
              }
            />
            <Heading>{t.content}</Heading>
            <Field
              label={t.role}
              language={lang}
              value={content.title}
              set={(v) => update('title', v)}
            />
            <Field
              label={t.summary}
              language={lang}
              rows={4}
              max={4000}
              value={content.summary}
              set={(v) => update('summary', v)}
            />
            <Field
              label={t.details}
              language={lang}
              optional
              rows={8}
              max={10000}
              value={content.details.join('\n')}
              set={(v) => update('details', v)}
            />
          </ListRow>
        );
      })}
      <Add
        label={t.add + ' · ' + t.career}
        onClick={() =>
          change((s) =>
            s.jobs.push({
              rowId: crypto.randomUUID(),
              company: '',
              start: new Date().toISOString().slice(0, 7),
              end: null,
              tech: [],
              values: { [lang]: { title: '', summary: '', details: [] } },
            }),
          )
        }
      />
      <Words keys={['present', 'more', 'less']} />
    </>
  );
}
function Schools() {
  const { site, t, change, lang } = useStudio();
  return (
    <>
      <Words keys={['education']} />
      {site.schools.map((item, i) => (
        <ListRow key={i} group="schools" index={i} name={item.name} pending={!item.values[lang]}>
          <Heading shared>{t.school}</Heading>
          <Field
            label={t.school}
            value={item.name}
            set={(v) =>
              change((s) => {
                s.schools[i].name = v;
              }, 'school' + i)
            }
          />
          <Field
            label={t.period}
            value={item.years}
            set={(v) =>
              change((s) => {
                s.schools[i].years = v;
              }, 'period' + i)
            }
          />
          <Heading>{t.degree}</Heading>
          <Field
            label={t.degree}
            language={lang}
            value={translation(item.values, lang)}
            set={(v) =>
              change(
                (s) => {
                  s.schools[i].values[lang] = v;
                },
                'degree' + i + lang,
              )
            }
          />
        </ListRow>
      ))}
      <Add
        label={t.add + ' · ' + t.training}
        onClick={() =>
          change((s) =>
            s.schools.push({
              rowId: crypto.randomUUID(),
              name: '',
              years: '',
              values: { [lang]: '' },
            }),
          )
        }
      />
    </>
  );
}
function Languages() {
  const { site, t, change, lang } = useStudio();
  return (
    <>
      <Words keys={['languages']} />
      {site.languages.map((l, i) => {
        const item = translation(l.values, lang);
        return (
          <ListRow key={i} group="languages" index={i} name={item.name} pending={!l.values[lang]}>
            <Field
              label={t.language + ' · BCP 47'}
              value={l.tag}
              code
              max={5}
              set={(v) =>
                change((s) => {
                  s.languages[i].tag = v;
                }, 'tag' + i)
              }
            />
            <Heading>{t.language}</Heading>
            {(['name', 'level'] as const).map((key) => (
              <Field
                key={key}
                label={t[key]}
                value={item[key]}
                language={lang}
                set={(v) =>
                  change(
                    (s) => {
                      s.languages[i].values[lang] = { ...item, [key]: v };
                    },
                    lang + i + key,
                  )
                }
              />
            ))}
          </ListRow>
        );
      })}
      <Add
        label={t.add + ' · ' + t.language}
        onClick={() =>
          change((s) =>
            s.languages.push({
              rowId: crypto.randomUUID(),
              tag: lang,
              values: { [lang]: { name: '', level: '' } },
            }),
          )
        }
      />
    </>
  );
}
function Stack() {
  const { site, t, change } = useStudio();
  return (
    <>
      <Visible id="stack" />
      <Words keys={['technologies']} />
      <Heading shared>{t.tech}</Heading>
      {site.stack.map((item, i) => {
        const logo = technologies.find((p) => p.slug === item.symbol);
        return (
          <ListRow key={i} group="stack" index={i} name={item.label}>
            <Field
              label={t.name}
              value={item.label}
              set={(v) =>
                change((s) => {
                  s.stack[i].label = v;
                }, 'stack' + i)
              }
            />
            <label class="field">
              <span>{t.choose}</span>
              <div class="brand-choice">
                {logo && (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d={logo.path} />
                  </svg>
                )}
                <select
                  value={item.symbol}
                  onChange={(e) => {
                    const selected = e.currentTarget.value;
                    change((s) => {
                      const icon = technologies.find((p) => p.slug === selected);
                      if (icon && (!item.label || item.label === logo?.title))
                        s.stack[i].label = icon.title;
                      s.stack[i].symbol = selected;
                    });
                  }}
                >
                  <option value="code">{t.default}</option>
                  {item.symbol.startsWith('/') && <option value={item.symbol}>{t.custom}</option>}
                  {[...technologies]
                    .sort((a, b) => a.title.localeCompare(b.title))
                    .map((c) => (
                      <option value={c.slug} key={c.slug}>
                        {c.title}
                      </option>
                    ))}
                </select>
              </div>
            </label>
            <Upload
              label={t.custom}
              value={item.symbol.startsWith('/') ? item.symbol : ''}
              set={(v) =>
                change((s) => {
                  s.stack[i].symbol = v || 'code';
                })
              }
            />
          </ListRow>
        );
      })}
      <Add
        label={t.add + ' · ' + t.tech}
        onClick={() => change((s) => s.stack.push({ label: '', symbol: 'code' }))}
      />
    </>
  );
}
function Contact() {
  const { site, change, t } = useStudio();
  return (
    <>
      <Visible id="contact" />
      <Heading shared>{t.contact}</Heading>
      <Field
        label={t.email}
        type="email"
        optional
        code
        value={site.email}
        set={(v) =>
          change((s) => {
            s.email = v;
          }, 'email')
        }
      />
      <Field
        label={t.url}
        type="url"
        optional
        max={1024}
        value={site.linkedin}
        code
        placeholder="https://"
        set={(v) =>
          change((s) => {
            s.linkedin = v;
          }, 'linkedin')
        }
      />
      <Heading>{t.labels}</Heading>
      <Words
        keys={[
          'contact',
          'conversation',
          'invitation',
          'network',
          'email',
          'copy',
          'copied',
          'back',
        ]}
      />
    </>
  );
}
function Artwork() {
  const { site, t, change, ui } = useStudio();
  const [active, setActive] = useState<IconName>('terminal');
  const label: Record<string, string> = {
    terminal: t.start,
    branch: t.career,
    pin: t.location,
    folder: t.portfolio,
    book: t.blog,
    user: t.about,
    download: t.resume,
    email: t.email,
    linkedin: t.url,
    globe: t.uiLang,
    sun: t.light,
    moon: t.dark,
  };
  const words = site.texts[ui];
  const choice = site.icons[active] ?? active;
  function set(v: string) {
    change((s) => {
      if (v && v !== active) s.icons[active] = v;
      else delete s.icons[active];
    });
  }
  return (
    <>
      <Heading shared>{t.mark}</Heading>
      <div class="image-pair">
        <Upload
          label={t.mark}
          value={site.logo}
          set={(v) =>
            change((s) => {
              s.logo = v;
            })
          }
        />
        <Upload
          label="Favicon"
          value={site.favicon}
          set={(v) =>
            change((s) => {
              s.favicon = v;
            })
          }
        />
      </div>
      <Upload
        label={t.share + ' · 1200 × 630'}
        value={site.share}
        set={(v) =>
          change((s) => {
            s.share = v;
          })
        }
      />
      <p class="note">{t.uploadHint}</p>
      <Heading shared>{t.icons}</Heading>
      <label class="field">
        <span>{t.edit}</span>
        <div class="brand-choice">
          <SiteIcon name={active} choice={choice} />
          <select value={active} onChange={(e) => setActive(e.currentTarget.value as IconName)}>
            {(Object.keys(paths) as IconName[]).map((k) => (
              <option key={k} value={k}>
                {label[k] || words['demo.' + k] || words[k] || k} · {k}
              </option>
            ))}
          </select>
        </div>
      </label>
      <div class="icon-grid">
        {Object.keys(iconChoices).map((k) => (
          <button
            type="button"
            key={k}
            aria-pressed={k === choice}
            title={k}
            aria-label={k}
            onClick={() => set(k)}
          >
            <SiteIcon name={active} choice={k} />
          </button>
        ))}
      </div>
      <Upload label={t.custom} value={choice.startsWith('/') ? choice : ''} set={set} />
      <button type="button" class="simple" onClick={() => set('')} disabled={choice === active}>
        {t.reset}
      </button>
    </>
  );
}
function Player() {
  const { site, change, t } = useStudio();
  return (
    <>
      <Visible id="player" />
      <Heading shared>{t.player}</Heading>
      <Field
        label={t.artist}
        value={site.player.artist}
        max={48}
        set={(v) =>
          change((s) => {
            s.player.artist = v;
          }, 'artist')
        }
      />
      <Field
        label={t.slug}
        value={site.player.address}
        max={64}
        set={(v) =>
          change((s) => {
            s.player.address = v;
          }, 'address')
        }
      />
      {site.player.tracks.map((track, i) => (
        <Field
          key={i}
          label={t.track + ' ' + (i + 1)}
          max={48}
          value={track}
          set={(v) =>
            change((s) => {
              s.player.tracks[i] = v;
            }, 'track' + i)
          }
        />
      ))}
      <Heading>{t.labels}</Heading>
      <Words keys={Object.keys(site.texts.en).filter((k) => k.startsWith('demo.'))} />
    </>
  );
}
function Labels() {
  const { t, site, lang, ui } = useStudio();
  const [search, setSearch] = useState('');
  const keys = Object.keys(site.texts[lang]).filter((key) =>
    [key, site.texts[lang][key], site.texts[ui][key]]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <label class="finder">
        <GlyphIcon name="search" />
        <input
          type="search"
          placeholder={t.search}
          aria-label={t.search}
          onInput={(e) => setSearch(e.currentTarget.value)}
        />
      </label>
      {keys.length ? <Words keys={keys} /> : <p class="note">{t.empty}</p>}
    </>
  );
}
function Search() {
  const { site, lang, change, t } = useStudio();
  const model = resolveLocale(site, lang);
  const seo = site.seo[lang];
  const automatic = seoText(model);
  const example = seoText({
    ...model,
    site: { ...site, seo: { ...site.seo, [lang]: { ...seo, title: '', description: '' } } },
  });
  const bind = (key: keyof Seo) => (v: string) =>
    change((s) => {
      s.seo[lang][key] = v;
    }, lang + key);
  return (
    <>
      <p class="note">{t.seoHint}</p>
      <Heading>{t.searchResult}</Heading>
      <article class="snippet" dir="auto" lang={lang}>
        <small dir="ltr">
          {site.name} / {lang}
        </small>
        <strong>{automatic.title}</strong>
        <p>{automatic.description}</p>
      </article>
      <Field
        label={t.title}
        language={lang}
        optional
        max={160}
        placeholder={example.title}
        value={seo.title}
        set={bind('title')}
        hint={automatic.title.length + ' / 60'}
      />
      <Field
        label={t.description}
        language={lang}
        optional
        rows={4}
        max={400}
        placeholder={example.description}
        value={seo.description}
        set={bind('description')}
        hint={automatic.description.length + ' / 160'}
      />
      <Heading>{t.share}</Heading>
      <article class="share-card" dir="auto" lang={lang}>
        <img src={seo.image || site.share || '/share.png'} alt="" />
        <strong>{automatic.shareTitle}</strong>
        <p>{automatic.shareDescription}</p>
      </article>
      <Field
        label={t.title}
        language={lang}
        optional
        max={160}
        placeholder={automatic.title}
        value={seo.shareTitle}
        set={bind('shareTitle')}
      />
      <Field
        label={t.description}
        language={lang}
        optional
        max={400}
        rows={3}
        placeholder={automatic.description}
        value={seo.shareDescription}
        set={bind('shareDescription')}
      />
      <Upload label={t.image + ' · ' + lang} value={seo.image} set={bind('image')} />
    </>
  );
}
function panelTitle(key: Panel, t: Messages) {
  return key === 'seo' ? 'SEO' : t[key];
}
export function Content({
  panel,
  navigate,
  go,
}: {
  panel: Panel | null;
  navigate: (p: Panel | null) => void;
  go: (section: string) => void;
}) {
  const { t } = useStudio();
  if (!panel)
    return (
      <>
        <div class="page-title">
          <h1>{t.site}</h1>
        </div>
        <div class="panel-list">
          {(Object.entries(pages) as [Panel, Glyph][]).map(([key, icon]) => (
            <button type="button" onClick={() => navigate(key)} key={key}>
              <GlyphIcon name={icon} />
              <span>{panelTitle(key, t)}</span>
              <GlyphIcon name="chevron" />
            </button>
          ))}
        </div>
      </>
    );
  const editors: Record<Panel, ComponentChildren> = {
    start: <Intro />,
    sections: <Order go={go} />,
    career: <Career />,
    tech: <Stack />,
    about: (
      <>
        <Visible id="about" />
        <Words keys={['about', 'bio']} />
      </>
    ),
    training: <Schools />,
    spoken: <Languages />,
    contact: <Contact />,
    brand: <Artwork />,
    player: <Player />,
    labels: <Labels />,
    seo: <Search />,
  };
  return (
    <>
      <div class="page-title sub">
        <Tool name="chevron" label={t.content} extra="reverse" onClick={() => navigate(null)} />
        <h1>{panelTitle(panel, t)}</h1>
      </div>
      {editors[panel]}
    </>
  );
}
