const params = new URLSearchParams(location.search);
const requested = params.get('lang') || navigator.language;
const pt = requested.toLowerCase().startsWith('pt');
const lang = pt ? 'pt-BR' : 'en';
const copy = pt
  ? {
      back: 'Voltar ao exemplo',
      create: 'Usar template',
      pause: 'Pausar',
      play: 'Reproduzir',
      setup: 'Como publicar',
      title: 'Conheça o Studio',
      description:
        'O Studio é o editor visual gratuito que vem com o portfólio. Veja nas capturas de tela como editar sua cópia sem programar.',
      steps: [
        [
          'Edição na página',
          'Selecione o título para escrever no próprio layout. Use o botão + para inserir blocos.',
        ],
        [
          'Projetos em destaque',
          'Escolha até três projetos para a página inicial. Arraste para mudar a ordem e confirme em Aplicar.',
        ],
        [
          'Biblioteca',
          'Teste as propriedades de um componente antes de inseri-lo na página. Abra o Storybook para ver outras variações.',
        ],
      ],
    }
  : {
      back: 'Back to example',
      create: 'Use template',
      pause: 'Pause',
      play: 'Play',
      setup: 'How to publish',
      title: 'Explore Studio',
      description:
        'Studio is the free visual editor included with your portfolio. These screenshots show how to edit your own copy without writing code.',
      steps: [
        [
          'Inline editing',
          'Select the title to write directly on the page. Use the + button to insert blocks.',
        ],
        [
          'Featured projects',
          'Pick up to three projects for your homepage. Drag to reorder them and select Apply.',
        ],
        [
          'Component library',
          'Try component settings before inserting a block. Explore additional variants in Storybook.',
        ],
      ],
    };
document.documentElement.lang = lang;
document.title = copy.title + ' · Profolio Kit';
const get = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const back = get<HTMLAnchorElement>('#back');
const home = get<HTMLAnchorElement>('#setup');
const locale = back.dataset.languages!.split(',').includes(requested) ? requested : lang;
back.href = '../' + locale + '/';
back.textContent = '← ' + copy.back;
home.href = '../../' + locale + '/#start';
home.textContent = copy.setup + ' ↓';
get('#create').textContent = copy.create + ' ↗︎';
get('h1').textContent = copy.title;
get('.description').textContent = copy.description;
const frames = Array.from(document.querySelectorAll<HTMLPictureElement>('picture'));
const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('.steps button'));
const control = get<HTMLButtonElement>('#play');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let current = 0;
let timer: number | undefined;
function show(index: number) {
  current = index;
  frames.forEach((frame, i) => {
    const active = i === index;
    frame.setAttribute('aria-hidden', String(!active));
    buttons[i].setAttribute('aria-pressed', String(active));
  });
  get('#caption').textContent = copy.steps[index][1];
}
function play(enabled: boolean) {
  clearInterval(timer);
  timer = enabled ? window.setInterval(() => show((current + 1) % frames.length), 6500) : undefined;
  control.textContent = (enabled ? 'Ⅱ ' : '▷ ') + (enabled ? copy.pause : copy.play);
  get('#caption').setAttribute('aria-live', enabled ? 'off' : 'polite');
}
frames.forEach((frame, i) => {
  const file = './' + lang + '-' + frame.dataset.screen;
  frame.querySelector('source')!.srcset = file + '-mobile.webp';
  const image = frame.querySelector('img')!;
  image.alt = copy.steps[i].join('. ');
  image.src = file + '-desktop.webp';
  const button = buttons[i];
  button.textContent = '0' + (i + 1) + '  ' + copy.steps[i][0];
  button.onclick = () => {
    play(false);
    show(i);
  };
});
control.onclick = () => play(timer === undefined);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) play(false);
});
reduced.addEventListener('change', () => play(false));
show(0);
play(!reduced.matches);
