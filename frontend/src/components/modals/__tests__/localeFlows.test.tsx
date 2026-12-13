import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ShortcutsModal } from '../ShortcutsModal'
import { TextModal, type TextFormData } from '../TextModal'
import { LoginPage } from '@/components/LoginPage'
import { useAuthStore } from '@/stores/authStore'
import { useLocaleStore } from '@/lib/locale'

vi.mock('@/api/client', () => ({
  authApi: {
    login: vi.fn(),
  },
}))

describe('Simplified Chinese UI flows', () => {
  beforeEach(() => {
    useLocaleStore.getState().setLocale('zh-CN')
    useAuthStore.setState({
      token: null,
      isAuthenticated: false,
      authMode: 'local',
      oidcLoginUrl: null,
    })
  })

  afterEach(() => {
    useLocaleStore.getState().setLocale('en')
  })

  it('shows the shortcuts dialog in Chinese and closes it', () => {
    const onClose = vi.fn()
    render(<ShortcutsModal open onClose={onClose} />)

    expect(screen.getByText('键盘快捷键')).toBeDefined()
    expect(screen.getByText('画布')).toBeDefined()
    expect(screen.getByText('节点')).toBeDefined()
    expect(screen.getByText('保存画布')).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: '关闭' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('switches the login page language without clearing entered credentials', () => {
    render(<LoginPage />)

    const username = screen.getByLabelText('用户名') as HTMLInputElement
    const password = screen.getByLabelText('密码') as HTMLInputElement
    fireEvent.change(username, { target: { value: 'admin' } })
    fireEvent.change(password, { target: { value: 'secret' } })

    fireEvent.click(screen.getByRole('button', { name: '切换语言为英文' }))

    expect(screen.getByLabelText('Username')).toBeDefined()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDefined()
    expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('admin')
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('secret')
  })

  it('edits text in explicit edit mode and submits the new value', () => {
    const onSubmit = vi.fn()
    render(
      <TextModal
        open
        mode="edit"
        onClose={vi.fn()}
        onSubmit={onSubmit}
        initial={{ text: '旧备注' }}
      />
    )

    expect(screen.getByText('编辑文本')).toBeDefined()
    const textarea = screen.getByPlaceholderText('输入文字…')
    fireEvent.change(textarea, { target: { value: '新的备注' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    expect(onSubmit).toHaveBeenCalledOnce()
    expect((onSubmit.mock.calls[0][0] as TextFormData).text).toBe('新的备注')
  })
})
