import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectMeta, relatedProjects, projectLink } from '../sync/native.js';
import { defaults, publicContent, normalize } from './state.js';

test('Project links survive hiding a card, detaching the role and deleting it', () => {
  const el = (tag, attrs, children) => ({ tag, attrs, children });
  const role = {
    id: 'role-1',
    slug: 'engineering',
    title: 'Engineer',
    company: 'Example',
    description: '',
  };
  const project = {
    title: 'Mobile',
    description: '',
    image: '',
    url: '',
    page: 'mobile',
    experienceId: role.id,
    showInExperience: true,
    stack: 'React Native',
  };
  const source = {
    ...defaults(),
    about: '',
    contactTitle: '',
    contactText: '',
    lang: 'en',
    jobs: [role],
    projects: [project],
  };
  const cards = () => relatedProjects(el, [project], role, 'en');
  const meta = () => projectMeta(el, [role], project, 'en');
  assert.equal(cards().children[0].children[0].attrs.href, '/en/portfolio/mobile/');
  assert.equal(normalize(source).projects[0].stack, project.stack);
  project.showInExperience = false;
  assert.equal(cards(), undefined);
  assert.equal(meta().children[1].attrs.href, '/en/experience/engineering/');
  const published = publicContent({ ...source, jobs: [] });
  assert.equal(published.projects[0].experienceId, undefined);
  assert.equal(projectLink(published.projects[0], 'en'), '/en/portfolio/mobile/');
  delete project.experienceId;
  assert.equal(meta().children.length, 1);
  assert.equal(cards(), undefined);
});
