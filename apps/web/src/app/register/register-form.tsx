'use client';

import { Button, Input, Label, TextField } from '@heroui/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

export function RegisterForm({
  mode = 'register',
}: {
  mode?: 'register' | 'login';
}) {
  const isLogin = mode === 'login';
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setError('');
    setPending(true);
    try {
      const response = await fetch(`/api/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: String(form.get('email')).trim(),
          password: form.get('password'),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(
          data.message || 'Не удалось выполнить запрос. Попробуйте ещё раз.',
        );
        return;
      }
      if (isLogin) {
        router.push('/');
        router.refresh();
      } else {
        setSuccess(true);
      }
    } catch {
      setError('Не удалось связаться с сервером. Попробуйте ещё раз.');
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="register-page">
      <div className="register-shell">
        <section className="register-aside" aria-label="О Video CRM">
          <div className="brand">
            <span className="brand-mark">▰</span>
            <span>
              video<span className="brand-light">crm</span>
              <span className="brand-dot">.</span>
            </span>
          </div>
          <div className="aside-content">
            <div className="eyebrow">
              <span className="eyebrow-dot" /> ПРОСТРАНСТВО ДЛЯ РАБОТЫ
            </div>
            <h2>
              Хорошие встречи.
              <br />
              <span>Отличные результаты.</span>
            </h2>
            <p>
              Все ваши встречи и контакты в одном месте. Освободите время для
              того, что действительно важно.
            </p>
          </div>
          <div className="aside-bottom">
            <span>МЕНЬШЕ РУТИНЫ</span>
            <span>БОЛЬШЕ ОБЩЕНИЯ ↗</span>
          </div>
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="orbit orbit-three" />
        </section>
        <section className="register-main">
          <div className="mobile-brand">
            video<span>crm</span>
            <b>.</b>
          </div>
          <div className="form-wrap">
            {success ? (
              <div className="success" role="status">
                <div className="success-icon">✓</div>
                <div className="form-kicker">ВСЁ ГОТОВО</div>
                <h1>Аккаунт создан</h1>
                <p>
                  Добро пожаловать в Video CRM! Ваш аккаунт успешно
                  зарегистрирован.
                </p>
                <Link href="/" className="auth-link">
                  Перейти на главную
                </Link>
              </div>
            ) : (
              <>
                <div className="form-kicker">
                  {isLogin
                    ? 'СНОВА РАДЫ ВАС ВИДЕТЬ'
                    : 'НАЧНИТЕ РАБОТУ С VIDEO CRM'}
                </div>
                <h1>
                  {isLogin ? 'Войдите в аккаунт' : 'Создайте аккаунт'}
                  <span className="heading-dot">.</span>
                </h1>
                <p className="form-intro">
                  {isLogin
                    ? 'Продолжите работу в Video CRM.'
                    : 'Всё начинается с простого знакомства.'}
                </p>
                <form onSubmit={handleSubmit} className="register-form">
                  <TextField
                    name="email"
                    type="email"
                    isRequired
                    className="field"
                  >
                    <Label>Email</Label>
                    <Input
                      autoComplete="email"
                      maxLength={254}
                      placeholder="you@company.com"
                      className="form-input"
                    />
                  </TextField>
                  <TextField
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    isRequired
                    className="field"
                  >
                    <Label>Пароль</Label>
                    <div className="password-wrap">
                      <Input
                        autoComplete={
                          isLogin ? 'current-password' : 'new-password'
                        }
                        minLength={1}
                        maxLength={1024}
                        placeholder={
                          isLogin ? 'Введите пароль' : 'Придумайте пароль'
                        }
                        className="form-input"
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={
                          showPassword ? 'Скрыть пароль' : 'Показать пароль'
                        }
                      >
                        {showPassword ? 'Скрыть' : 'Показать'}
                      </button>
                    </div>
                  </TextField>
                  {!isLogin && (
                    <p className="password-hint">
                      Используйте надёжный пароль для защиты аккаунта.
                    </p>
                  )}
                  {error && (
                    <p className="form-error" role="alert">
                      {error}
                    </p>
                  )}
                  <Button
                    type="submit"
                    isPending={pending}
                    className="submit-button"
                  >
                    {pending
                      ? isLogin
                        ? 'Входим...'
                        : 'Создаём аккаунт...'
                      : isLogin
                        ? 'Войти'
                        : 'Создать аккаунт'}{' '}
                    <span aria-hidden="true">↗</span>
                  </Button>
                </form>
                <p className="form-note">
                  {isLogin ? 'Ещё нет аккаунта? ' : 'Уже есть аккаунт? '}
                  <Link
                    className="auth-link"
                    href={isLogin ? '/register' : '/login'}
                  >
                    {isLogin ? 'Зарегистрироваться' : 'Войти'}
                  </Link>
                </p>
              </>
            )}
          </div>
          <div className="main-footer">
            <span>© {new Date().getFullYear()} VIDEO CRM</span>
            <span>СОЗДАНО ДЛЯ ВАШИХ ИДЕЙ ✳</span>
          </div>
        </section>
      </div>
    </main>
  );
}
