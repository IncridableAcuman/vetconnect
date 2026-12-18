import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';

beforeEach(() => {
  window.localStorage.clear();
  window.history.pushState({}, '', '/');
});

afterEach(() => {
  window.localStorage.clear();
});

describe('landing page language switcher', () => {
  it('translates the landing page and remembers the chosen language', () => {
    const { unmount } = render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Tilni tanlash' }));
    fireEvent.click(screen.getByRole('option', { name: /Русский/ }));

    expect(
      screen.getByRole('heading', { name: 'Квалифицированные ветеринары' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Все услуги на одной платформе')).toBeInTheDocument();
    expect(window.localStorage.getItem('vetconnect:language')).toBe('ru');

    unmount();
    render(<App />);

    expect(
      screen.getByRole('heading', { name: 'Квалифицированные ветеринары' }),
    ).toBeInTheDocument();
  });

  it('opens the mobile navigation menu', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Menyuni ochish' }));

    expect(screen.getByRole('button', { name: 'Menyuni yopish' })).toBeInTheDocument();
    expect(screen.getAllByRole('navigation', { name: 'Asosiy navigatsiya' })).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'RU' })).toBeInTheDocument();
  });
});
