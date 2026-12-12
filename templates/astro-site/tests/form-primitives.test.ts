import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import * as cheerio from 'cheerio';
import { beforeAll, describe, expect, it } from 'vitest';
import Checkbox from '../src/components/form/Checkbox.astro';
import FormError from '../src/components/form/FormError.astro';
import FormStatus from '../src/components/form/FormStatus.astro';
import Select from '../src/components/form/Select.astro';
import SubmitButton from '../src/components/form/SubmitButton.astro';
import Textarea from '../src/components/form/Textarea.astro';
import TextInput from '../src/components/form/TextInput.astro';

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});

type Component = Parameters<AstroContainer['renderToString']>[0];

async function render(component: Component, props: Record<string, unknown>, slot?: string) {
  const html = await container.renderToString(component, { props, slots: slot ? { default: slot } : {} });
  return cheerio.load(html);
}

const CONTROLS = [
  ['TextInput', TextInput, 'input'],
  ['Textarea', Textarea, 'textarea'],
  ['Select', Select, 'select'],
  ['Checkbox', Checkbox, 'input'],
] as const;

describe.each(CONTROLS)('%s', (_name, component, tag) => {
  const base = { name: 'email', label: 'Email', options: [{ value: 'a', label: 'A' }] };

  it('labels its control with <label for>, and takes its id from name unless given one', async () => {
    const $ = await render(component, base);
    const control = $(tag);
    expect(control.attr('id')).toBe('email');
    expect(control.attr('name')).toBe('email');
    expect($('label[for="email"]').text()).toContain('Email');

    const $other = await render(component, { ...base, id: 'contact-email' });
    expect($other(tag).attr('id')).toBe('contact-email');
    expect($other('label[for="contact-email"]').length).toBe(1);
  });

  it('is neither invalid nor described when it has no hint or error', async () => {
    const $ = await render(component, base);
    expect($(tag).attr('aria-invalid')).toBeUndefined();
    expect($(tag).attr('aria-describedby')).toBeUndefined();
  });

  it('points aria-describedby at its hint', async () => {
    const $ = await render(component, { ...base, hint: 'We reply within a day.' });
    expect($(tag).attr('aria-describedby')).toBe('email-hint');
    expect($('#email-hint').text()).toContain('We reply within a day.');
    expect($(tag).attr('aria-invalid')).toBeUndefined();
  });

  it('marks an error with aria-invalid and points aria-describedby at the hint and the error', async () => {
    const $ = await render(component, { ...base, hint: 'We reply within a day.', error: 'Enter an email address.' });
    expect($(tag).attr('aria-invalid')).toBe('true');
    expect($(tag).attr('aria-describedby')).toBe('email-hint email-error');
    expect($('#email-error').text()).toContain('Enter an email address.');
  });

  it('passes required to the control', async () => {
    const $ = await render(component, { ...base, required: true });
    expect($(tag).attr('required')).toBeDefined();
  });
});

describe('TextInput', () => {
  it('passes type, value, autocomplete and native validation attributes to the input', async () => {
    const $ = await render(TextInput, {
      name: 'phone',
      label: 'Phone',
      type: 'tel',
      value: '+84 90',
      autocomplete: 'tel',
      inputmode: 'tel',
      minlength: 6,
      maxlength: 20,
      pattern: '[0-9 +]+',
    });
    const input = $('input');
    expect(input.attr('type')).toBe('tel');
    expect(input.attr('value')).toBe('+84 90');
    expect(input.attr('autocomplete')).toBe('tel');
    expect(input.attr('inputmode')).toBe('tel');
    expect(input.attr('minlength')).toBe('6');
    expect(input.attr('maxlength')).toBe('20');
    expect(input.attr('pattern')).toBe('[0-9 +]+');
  });

  it('defaults to type text', async () => {
    const $ = await render(TextInput, { name: 'name', label: 'Name' });
    expect($('input').attr('type')).toBe('text');
  });
});

describe('Textarea', () => {
  it('renders its value as the textarea content', async () => {
    const $ = await render(Textarea, { name: 'message', label: 'Message', value: 'Hello <there>' });
    expect($('textarea').text()).toBe('Hello <there>');
  });
});

describe('Select', () => {
  const options = [
    { value: 'web', label: 'Website' },
    { value: 'app', label: 'App' },
  ];

  it('renders its options, selects the one matching value, and leads with an empty placeholder', async () => {
    const $ = await render(Select, { name: 'topic', label: 'Topic', options, value: 'app', placeholder: 'Choose' });
    const rendered = $('option')
      .toArray()
      .map((el) => [$(el).attr('value'), $(el).text(), $(el).attr('selected') !== undefined]);
    expect(rendered).toEqual([
      ['', 'Choose', false],
      ['web', 'Website', false],
      ['app', 'App', true],
    ]);
  });
});

describe('Checkbox', () => {
  it('renders a checkbox with its value and checked state', async () => {
    const $ = await render(Checkbox, { name: 'consent', label: 'I agree', value: 'yes', checked: true });
    const input = $('input');
    expect(input.attr('type')).toBe('checkbox');
    expect(input.attr('value')).toBe('yes');
    expect(input.attr('checked')).toBeDefined();
  });
});

describe('FormError', () => {
  it('renders nothing when there are no errors and no message', async () => {
    const $ = await render(FormError, { title: 'Check the form' });
    expect($('body').text().trim()).toBe('');
    expect($('[role="alert"]').length).toBe(0);
  });

  it('announces a summary that links each error to its field', async () => {
    const $ = await render(FormError, {
      title: 'Check the form',
      errors: [
        { id: 'email', message: 'Enter an email address.' },
        { id: 'message', message: 'Write a message.' },
      ],
    });
    const summary = $('[role="alert"]');
    expect(summary.text()).toContain('Check the form');
    const links = $('a')
      .toArray()
      .map((el) => [$(el).attr('href'), $(el).text().trim()]);
    expect(links).toEqual([
      ['#email', 'Enter an email address.'],
      ['#message', 'Write a message.'],
    ]);
  });

  it('renders a form-level message from its slot', async () => {
    const $ = await render(FormError, { title: 'Not sent' }, 'Try again in a minute.');
    expect($('[role="alert"]').text()).toContain('Try again in a minute.');
  });

  it('takes focus on load with autofocus, so a page re-rendered by the server announces it', async () => {
    const errors = [{ id: 'email', message: 'Enter an email address.' }];
    const $ = await render(FormError, { title: 'Check the form', errors, autofocus: true });
    const summary = $('[role="alert"]');
    expect(summary.attr('autofocus')).toBeDefined();
    expect(summary.attr('tabindex')).toBe('-1');
    expect((await render(FormError, { title: 'Check the form', errors }))('[autofocus]').length).toBe(0);
  });
});

describe('FormStatus', () => {
  it('announces a success message with role="status", labelled by its title', async () => {
    const $ = await render(FormStatus, { id: 'sent', title: 'Message sent' }, 'We reply within a day.');
    const status = $('[role="status"]');
    expect(status.attr('id')).toBe('sent');
    expect(status.attr('aria-labelledby')).toBe('sent-title');
    expect($('#sent-title').text().trim()).toBe('Message sent');
    expect(status.text()).toContain('We reply within a day.');
    expect(status.attr('tabindex')).toBe('-1');
    expect(status.attr('autofocus')).toBeUndefined();
  });

  it('takes focus on load with autofocus', async () => {
    const $ = await render(FormStatus, { title: 'Message sent', autofocus: true });
    expect($('[role="status"]').attr('autofocus')).toBeDefined();
  });
});

describe('SubmitButton', () => {
  it('renders a submit button that passes name and value', async () => {
    const $ = await render(SubmitButton, { name: 'intent', value: 'delete' }, 'Delete');
    const button = $('button');
    expect(button.attr('type')).toBe('submit');
    expect(button.attr('name')).toBe('intent');
    expect(button.attr('value')).toBe('delete');
    expect(button.text().trim()).toBe('Delete');
  });
});
