import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ComponentCard } from './ComponentCard';
import type { GeneratedComponent } from '../types';

const component: GeneratedComponent = {
  id: 'a',
  prompt: '카드 만들어줘',
  code: 'const A = () => <p>안녕</p>;\nrender(<A />);',
  createdAt: new Date('2026-01-02T03:04:05.000Z'),
};

const setup = (props: { streaming?: boolean; code?: string; onStop?: () => void } = {}) => {
  const ui = (p: typeof props) => (
    <ComponentCard
      component={{ ...component, code: p.code ?? component.code }}
      streaming={p.streaming}
      onStop={p.onStop}
      onRemove={vi.fn()}
      onRegenerate={vi.fn()}
      isLoading={false}
    />
  );
  const view = render(ui(props));
  return { ...view, update: (p: typeof props) => view.rerender(ui(p)) };
};

const tab = (name: string) => screen.getByRole('button', { name });

describe('ComponentCard 스트리밍', () => {
  it('스트리밍 중에는 코드 탭이 열리고 받은 코드를 보여준다', () => {
    setup({ streaming: true, code: 'const Par' });

    expect(screen.getByRole('heading', { name: '코드' })).toBeInTheDocument();
    expect(screen.getByText('const Par')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '미리보기' })).not.toBeInTheDocument();
  });

  it('스트리밍 중에는 미리보기 탭, 재생성, 삭제가 비활성화된다', () => {
    setup({ streaming: true, code: 'const Par' });

    expect(tab('미리보기')).toBeDisabled();
    expect(tab('재생성')).toBeDisabled();
    expect(tab('삭제')).toBeDisabled();
  });

  it('스트리밍이 끝나면 미리보기 탭으로 자동 전환된다', () => {
    const { update } = setup({ streaming: true, code: 'const A = 1;' });
    expect(screen.getByRole('heading', { name: '코드' })).toBeInTheDocument();
    update({ streaming: false, code: component.code });

    expect(screen.getByRole('heading', { name: '미리보기' })).toBeInTheDocument();
    expect(tab('미리보기')).toBeEnabled();
  });

  it('스트리밍이 끝난 뒤에는 코드 탭으로 다시 바꿀 수 있다', async () => {
    const user = userEvent.setup();
    const { update } = setup({ streaming: true, code: 'x' });
    expect(screen.getByRole('heading', { name: '코드' })).toBeInTheDocument();
    update({ streaming: false });

    await user.click(tab('코드'));
    expect(screen.getByRole('heading', { name: '코드' })).toBeInTheDocument();
  });

  it('스트리밍이 아닌 카드는 기존처럼 미리보기로 시작한다', () => {
    setup();
    expect(screen.getByRole('heading', { name: '미리보기' })).toBeInTheDocument();
    expect(tab('재생성')).toBeEnabled();
  });

  it('스트리밍 중에는 중지 버튼이 보이고 누르면 onStop을 호출한다', async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    setup({ streaming: true, code: 'const A', onStop });

    await user.click(tab('중지'));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('스트리밍이 아니면 중지 버튼이 없다', () => {
    setup({ onStop: vi.fn() });
    expect(screen.queryByRole('button', { name: '중지' })).not.toBeInTheDocument();
  });
});
