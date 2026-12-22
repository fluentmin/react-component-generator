import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PromptInput } from './PromptInput';

describe('PromptInput', () => {
  it('프롬프트가 비어 있으면 생성 버튼이 비활성이다', () => {
    render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
    expect(screen.getByRole('button', { name: '컴포넌트 생성' })).toBeDisabled();
  });

  it('입력하면 버튼이 활성화되고 클릭 시 입력값으로 onGenerate가 호출된다', async () => {
    const onGenerate = vi.fn();
    const user = userEvent.setup();
    render(<PromptInput onGenerate={onGenerate} isLoading={false} />);

    await user.type(screen.getByRole('textbox'), '프로필 카드');
    const submit = screen.getByRole('button', { name: '컴포넌트 생성' });
    expect(submit).toBeEnabled();

    await user.click(submit);
    expect(onGenerate).toHaveBeenCalledWith('프로필 카드');
  });

  it('로딩 중에는 생성 버튼이 비활성이고 "생성 중..." 을 보여준다', () => {
    render(<PromptInput onGenerate={vi.fn()} isLoading={true} />);
    expect(screen.getByRole('button', { name: '생성 중...' })).toBeDisabled();
  });

  describe('프롬프트 길이 제한', () => {
    const pasteText = async (text: string) => {
      const user = userEvent.setup();
      await user.click(screen.getByRole('textbox'));
      await user.paste(text);
      return user;
    };

    it('현재 글자 수를 "n/500" 형식으로 보여준다', async () => {
      render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
      expect(screen.getByText('0/500')).toBeInTheDocument();

      await pasteText('카드');
      expect(screen.getByText('2/500')).toBeInTheDocument();
    });

    it('500자까지는 에러 없이 생성 버튼이 활성이다', async () => {
      render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
      await pasteText('가'.repeat(500));

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: '컴포넌트 생성' })).toBeEnabled();
    });

    it('501자를 넘으면 에러 메시지를 보여준다', async () => {
      render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
      await pasteText('가'.repeat(501));

      expect(screen.getByRole('alert')).toHaveTextContent('프롬프트는 500자까지 입력할 수 있습니다.');
      expect(screen.getByText('501/500')).toBeInTheDocument();
    });

    it('501자를 넘으면 생성 버튼이 비활성이다', async () => {
      render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
      await pasteText('가'.repeat(501));

      expect(screen.getByRole('button', { name: '컴포넌트 생성' })).toBeDisabled();
    });

    it('501자를 넘으면 Ctrl+Enter로도 onGenerate가 호출되지 않는다', async () => {
      const onGenerate = vi.fn();
      render(<PromptInput onGenerate={onGenerate} isLoading={false} />);
      const user = await pasteText('가'.repeat(501));

      await user.keyboard('{Control>}{Enter}{/Control}');
      expect(onGenerate).not.toHaveBeenCalled();
    });
  });

  describe('프롬프트 히스토리', () => {
    const submit = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
      await user.clear(screen.getByRole('textbox'));
      await user.type(screen.getByRole('textbox'), text);
      await user.click(screen.getByRole('button', { name: '컴포넌트 생성' }));
    };

    it('히스토리가 비어 있으면 최근 프롬프트 영역을 보여주지 않는다', () => {
      render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
      expect(screen.queryByText('최근 프롬프트')).not.toBeInTheDocument();
    });

    it('제출한 프롬프트가 최근 프롬프트에 최신순으로 쌓인다', async () => {
      const user = userEvent.setup();
      render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
      await submit(user, '첫째');
      await submit(user, '둘째');

      const items = screen.getAllByTestId('history-item');
      expect(items.map((el) => el.textContent)).toEqual(['둘째', '첫째']);
    });

    it('히스토리 항목을 누르면 입력창에 채워진다', async () => {
      const user = userEvent.setup();
      render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
      await submit(user, '다시 쓸 프롬프트');
      await user.clear(screen.getByRole('textbox'));

      await user.click(screen.getByTestId('history-item'));
      expect(screen.getByRole('textbox')).toHaveValue('다시 쓸 프롬프트');
    });

    it('다시 마운트해도 히스토리가 유지된다', async () => {
      const user = userEvent.setup();
      const first = render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
      await submit(user, '유지될 프롬프트');
      first.unmount();

      render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
      expect(screen.getByTestId('history-item')).toHaveTextContent('유지될 프롬프트');
    });

    it('기록 지우기를 누르면 히스토리가 비워진다', async () => {
      const user = userEvent.setup();
      render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
      await submit(user, '지울 프롬프트');

      await user.click(screen.getByRole('button', { name: '기록 지우기' }));
      expect(screen.queryByTestId('history-item')).not.toBeInTheDocument();
    });
  });
});
