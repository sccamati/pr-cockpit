// @vitest-environment jsdom
import { mount, flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '@/App.vue'

const revealed = vi.hoisted(() => [] as number[])
const api = vi.hoisted(() => ({
  projects: vi.fn(),
  repositories: vi.fn(),
  pullRequests: vi.fn(),
  quizProgress: vi.fn(),
  pullRequest: vi.fn(),
  fileDiff: vi.fn(),
  generateSummary: vi.fn(),
  explainFile: vi.fn(),
  askAboutFile: vi.fn(),
  fileQuestions: vi.fn(),
  savedSummary: vi.fn(),
  savedQuiz: vi.fn(),
  composeQuiz: vi.fn(),
  answerQuiz: vi.fn(),
  fileReviews: vi.fn(),
  setFileReviewed: vi.fn(),
  setReadingPath: vi.fn(),
  fileReviewProgress: vi.fn(),
  changedPathsSince: vi.fn(),
  commentThreads: vi.fn(),
  createThread: vi.fn(),
  replyToThread: vi.fn(),
  setThreadStatus: vi.fn(),
  editComment: vi.fn(),
  deleteComment: vi.fn(),
  config: vi.fn(),
  codeUsages: vi.fn(),
  codeSource: vi.fn(),
  setVote: vi.fn(),
}))

vi.mock('@/api', () => ({ api }))
vi.mock('@/features/diff/MonacoDiff.vue', () => ({
  default: {
    name: 'MonacoDiff',
    props: ['path', 'originalPath', 'originalText', 'modifiedText', 'sideBySide', 'commentLines', 'resolvedLines', 'zoneLines', 'usages'],
    emits: ['openLine', 'zones'],
    // Options-API methods land on the instance, which is what the template ref holds, so
    // App can call revealLine on the stub exactly as it calls it on the real editor.
    methods: {
      revealLine: (line: number) => revealed.push(line),
      goToDiff: () => {},
      focusEditor: () => {},
      selectedText: () => 'zaznaczony kod',
      // Stands in for Monaco's view zones: a real container per line, so the teleported
      // conversation actually renders and can be asserted on.
      syncZones(this: any) {
        const host = this.$el as HTMLElement
        host.querySelectorAll('.test-zone').forEach((node: Element) => node.remove())
        this.$emit('zones', (this.zoneLines ?? []).map((line: number) => {
          const el = document.createElement('div')
          el.className = 'test-zone'
          host.appendChild(el)
          return { line, el }
        }))
      },
    },
    mounted(this: any) { this.syncZones() },
    watch: {
      zoneLines: {
        deep: true,
        handler(this: any) { void this.$nextTick(() => this.syncZones()) },
      },
    },
    template: '<div class="test-diff">Diff</div>',
  },
}))

const details = {
  id: 123,
  title: 'A long pull request title',
  author: 'Anna',
  repository: 'Repo A',
  status: 'active',
  createdAt: '2026-09-01T12:00:00Z',
  description: 'Description',
  sourceBranch: 'feature',
  targetBranch: 'main',
  reviewers: [],
  changedFilesCount: 3,
  changedFiles: [
    { path: '/src/first.cs', changeType: 'edit', originalPath: null },
    { path: '/src/second.cs', changeType: 'add', originalPath: null },
    { path: '/tests/third.cs', changeType: 'edit', originalPath: null },
  ],
  commitsCount: 2,
  commits: [
    { id: 'aaaaaaaaa', message: 'First change\nBody', author: 'Anna', authoredAt: '2026-09-01T12:00:00Z' },
    { id: 'bbbbbbbbb', message: 'Add tests', author: 'Jan', authoredAt: null },
  ],
  workItems: [],
}

// Two pushes: the "changes since update N" filter only exists when there is more than one.
const withIterations = {
  ...details,
  iterations: [{ id: 1, sourceCommitSha: 'aaaaaaaaa' }, { id: 2, sourceCommitSha: 'bbbbbbbbb' }],
}

beforeEach(() => {
  vi.resetAllMocks()
  revealed.length = 0
  api.projects.mockResolvedValue([{ id: 'project', name: 'Project' }])
  api.repositories.mockResolvedValue([{ id: 'repo-a', name: 'Repo A' }])
  api.pullRequests.mockResolvedValue([details])
  api.quizProgress.mockResolvedValue([])
  api.pullRequest.mockResolvedValue(details)
  api.savedSummary.mockResolvedValue(null)
  api.savedQuiz.mockResolvedValue(null)
  api.fileDiff.mockImplementation(async (_project, _repository, _id, path) => ({
    kind: 'text', path, originalPath: null, originalText: 'old', modifiedText: 'new',
  }))
  api.generateSummary.mockResolvedValue({
    schemaVersion: 2,
    criticalFiles: [],
    summary: 'Zmieniono przepływ faktur. Dodano testy.',
    baseCommitSha: 'a'.repeat(40),
    headCommitSha: 'b'.repeat(40),
    contextReport: {
      changedFiles: 3, includedFiles: 2, includedDiffCharacters: 20,
      wasLimited: true, omittedFiles: [{ path: '/tests/third.cs', reason: 'fileCharacterLimit' }],
    },
  })
  api.explainFile.mockImplementation(async (_project, _repository, _id, path) => ({
    schemaVersion: 2, path, headCommitSha: 'b'.repeat(40), sentences: [`Wyjaśnienie dla ${path}.`],
  }))
  api.fileQuestions.mockResolvedValue([])
  api.askAboutFile.mockImplementation(async (_project, _repository, _id, path, question, selection) => ({
    schemaVersion: 2, path, question, selection: selection ?? null,
    sentences: [`Odpowiedź na: ${question}.`], blobId: null, headCommitSha: 'b'.repeat(40),
    askedAt: '2026-09-01T12:00:00Z',
  }))
  api.fileReviews.mockResolvedValue({
    files: [], readingPath: { paths: [], position: 0, headCommitSha: null, updatedAt: null }, updatedAt: null,
  })
  api.fileReviewProgress.mockResolvedValue([])
  api.commentThreads.mockResolvedValue([])
  api.config.mockResolvedValue({ commentsEnabled: true })
  api.setReadingPath.mockImplementation(async (_project, _repository, _id, paths, position, headCommitSha) =>
    ({ paths, position: position ?? 0, headCommitSha: headCommitSha ?? null, updatedAt: null }))
  api.setFileReviewed.mockImplementation(async (_project, _repository, _id, update) => ({
    entry: update.reviewed
      ? { path: update.path, blobId: update.blobId ?? null, headSha: update.headCommitSha ?? null, updatedAt: '2026-09-01T12:00:00Z' }
      : null,
    reviewedCount: update.reviewed ? 1 : 0,
  }))
  window.matchMedia = vi.fn().mockReturnValue({ matches: false })
})

describe('PR review', () => {
  it('shows commits and moves through search matches without marking files automatically', async () => {
    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('.commit-list li').map(item => item.text())).toEqual([
      expect.stringContaining('aaaaaaaaFirst change'),
      expect.stringContaining('bbbbbbbbAdd tests'),
    ])
    expect(wrapper.text()).toContain('0 / 3 obejrzanych')

    await wrapper.find('.file-filter button:nth-child(2)').trigger('click')
    await wrapper.find('#file-search').setValue('/src/')
    expect(wrapper.findAll('.changed-files li')).toHaveLength(2)
    await wrapper.find('.next-file-button').trigger('click')
    await flushPromises()
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('first.cs')
    expect(wrapper.find('.diff-toolbar-title').attributes('title')).toBe('/src/first.cs')
    expect(wrapper.find('.review-check input').element.checked).toBe(false)
    expect(wrapper.text()).toContain('0 / 3 obejrzanych')

    await wrapper.find('.review-check input').setValue(true)
    expect(wrapper.findAll('.changed-files li')).toHaveLength(1)
    expect(wrapper.text()).toContain('1 / 3 obejrzanych')
    await wrapper.find('.next-file-button').trigger('click')
    await flushPromises()
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('second.cs')
    expect(wrapper.find('.diff-toolbar-title').attributes('title')).toBe('/src/second.cs')
    expect(api.fileDiff).toHaveBeenCalledWith('project', 'repo-a', 123, '/src/second.cs', undefined)

    await wrapper.find('.review-check input').setValue(true)
    expect(wrapper.find('.next-file-button').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('Brak nieobejrzanych plików w wynikach wyszukiwania.')
    await wrapper.find('#file-search').setValue('')
    await wrapper.find('.next-file-button').trigger('click')
    await flushPromises()
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('third.cs')
    expect(wrapper.find('.diff-toolbar-title').attributes('title')).toBe('/tests/third.cs')
    await wrapper.find('.review-check input').setValue(true)
    expect(wrapper.text()).toContain('Wszystkie pliki obejrzane.')
    wrapper.unmount()
  })

  it('folds noise files into their own group and walks them after the code', async () => {
    const withNoise = {
      ...details,
      changedFilesCount: 5,
      changedFiles: [
        ...details.changedFiles,
        { path: '/package-lock.json', changeType: 'edit', originalPath: null, category: 'lockFile' },
        { path: '/dist/app.js', changeType: 'add', originalPath: null, category: 'buildOutput' },
      ],
    }
    api.pullRequests.mockResolvedValue([withNoise])
    api.pullRequest.mockResolvedValue(withNoise)

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()

    // The code tree holds only the three source files; the noise sits in a collapsed group.
    expect(wrapper.findAll('.changed-files li')).toHaveLength(3)
    expect(wrapper.find('.noise-summary').text()).toBe('Szum (2)')
    expect(wrapper.findAll('.noise-section li')).toHaveLength(2)
    expect(wrapper.find('.noise-section').attributes('open')).toBeUndefined()

    // "Next unreviewed" clears the code before it offers a lockfile. Inside the noise
    // group the tree order applies, so /dist/app.js comes before the file at the root.
    for (const expected of ['first.cs', 'second.cs', 'third.cs', 'app.js', 'package-lock.json']) {
      await wrapper.find('.next-file-button').trigger('click')
      await flushPromises()
      expect(wrapper.find('.diff-toolbar h4').text()).toBe(expected)
      await wrapper.find('.review-check input').setValue(true)
    }
    expect(wrapper.text()).toContain('Wszystkie pliki obejrzane.')
    wrapper.unmount()
  })

  it('offers the AI ranking as a proposal and writes the reading path only once accepted', async () => {
    api.generateSummary.mockResolvedValue({
      schemaVersion: 2,
      summary: 'Zmieniono przepływ faktur. Dodano testy.',
      sentences: ['Zmieniono przepływ faktur.', 'Dodano testy.'],
      baseCommitSha: 'a'.repeat(40),
      headCommitSha: 'b'.repeat(40),
      criticalFiles: [
        { path: '/src/second.cs', role: 'Wejście do wysyłki.', why: 'Początek całego flow.' },
        { path: '/src/first.cs', role: 'Walidacja danych.', why: 'Tu jest reguła biznesowa.' },
      ],
      contextReport: { changedFiles: 3, includedFiles: 3, includedDiffCharacters: 20, wasLimited: false, omittedFiles: [] },
    })

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()

    // Nothing is proposed before the summary exists, and nothing is ever written on its own.
    expect(wrapper.find('.critical-proposal').exists()).toBe(false)
    await wrapper.find('.summary-button').trigger('click')
    await flushPromises()
    expect(wrapper.find('.critical-proposal').exists()).toBe(true)
    expect(api.setReadingPath).not.toHaveBeenCalled()
    expect(wrapper.findAll('.critical-list li')).toHaveLength(0)

    // The ranking also labels the rows in the file tree.
    expect(wrapper.findAll('.file-role').map(role => role.text()))
      .toEqual(['Walidacja danych.', 'Wejście do wysyłki.'])

    // Accepting keeps the model's order, and the proposal gives way to the real path.
    await wrapper.find('.critical-accept').trigger('click')
    await flushPromises()
    expect(api.setReadingPath).toHaveBeenCalledWith('project', 'repo-a', 123, ['/src/second.cs', '/src/first.cs'], 0, null)
    expect(wrapper.find('.critical-proposal').exists()).toBe(false)
    expect(wrapper.findAll('.critical-list li')).toHaveLength(2)
    wrapper.unmount()
  })

  it('leaves a reading path the user already built alone', async () => {
    api.fileReviews.mockResolvedValue({
      files: [], readingPath: { paths: ['/tests/third.cs'], position: 0, headCommitSha: null, updatedAt: null }, updatedAt: null,
    })
    api.generateSummary.mockResolvedValue({
      schemaVersion: 2,
      summary: 'Zmieniono przepływ faktur. Dodano testy.',
      sentences: ['Zmieniono przepływ faktur.', 'Dodano testy.'],
      baseCommitSha: 'a'.repeat(40),
      headCommitSha: 'b'.repeat(40),
      criticalFiles: [{ path: '/src/first.cs', role: 'Walidacja danych.', why: 'Reguła biznesowa.' }],
      contextReport: { changedFiles: 3, includedFiles: 3, includedDiffCharacters: 20, wasLimited: false, omittedFiles: [] },
    })

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    await wrapper.find('.summary-button').trigger('click')
    await flushPromises()

    expect(wrapper.find('.critical-proposal').exists()).toBe(false)
    expect(wrapper.findAll('.critical-list li')).toHaveLength(1)
    // The label still shows — it informs without overwriting anything.
    expect(wrapper.find('.file-role').text()).toBe('Walidacja danych.')
    wrapper.unmount()
  })

  it('explains the open file on demand and drops an explanation that arrives after a file switch', async () => {
    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    await wrapper.find('.next-file-button').trigger('click')
    await flushPromises()

    // Nothing is explained until asked, and the diff is never replaced by the explanation.
    expect(wrapper.find('.file-explanation').exists()).toBe(false)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }))
    await flushPromises()
    expect(api.explainFile).toHaveBeenCalledWith('project', 'repo-a', 123, '/src/first.cs')
    expect(wrapper.find('.file-explanation').text()).toContain('Wyjaśnienie dla /src/first.cs.')
    expect(wrapper.find('.test-diff').exists()).toBe(true)

    // An answer for the file you just left must not appear over the file you moved to.
    let resolveLate!: (value: unknown) => void
    api.explainFile.mockReturnValueOnce(new Promise(resolve => { resolveLate = resolve }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }))
    await wrapper.find('.next-file-button').trigger('click')
    await flushPromises()
    resolveLate({ schemaVersion: 2, path: '/src/first.cs', headCommitSha: null, sentences: ['Spóźnione.'] })
    await flushPromises()
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('second.cs')
    expect(wrapper.find('.file-explanation').exists()).toBe(false)
    wrapper.unmount()
  })

  it('asks about the open file, keeps the thread, and drops an answer that arrives after a file switch', async () => {
    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    await wrapper.find('.next-file-button').trigger('click')
    await flushPromises()

    // The saved conversation is read when the file opens; nothing is asked until asked.
    expect(api.fileQuestions).toHaveBeenCalledWith('project', 'repo-a', 123, '/src/first.cs')
    expect(api.askAboutFile).not.toHaveBeenCalled()

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    await flushPromises()
    await wrapper.find('.file-chat textarea').setValue('Po co jest ten kawałek?')
    let resolveAnswer!: (value: unknown) => void
    api.askAboutFile.mockReturnValueOnce(new Promise(resolve => { resolveAnswer = resolve }))
    await wrapper.find('.file-chat .comment-send').trigger('click')

    // The question is in the thread and the box is empty before the answer comes back.
    expect(wrapper.find('.file-chat-thread').text()).toContain('Po co jest ten kawałek?')
    expect((wrapper.find('.file-chat textarea').element as HTMLTextAreaElement).value).toBe('')
    resolveAnswer({
      schemaVersion: 2, path: '/src/first.cs', question: 'Po co jest ten kawałek?', selection: null,
      sentences: ['Odpowiedź na: Po co jest ten kawałek?.'], blobId: null, headCommitSha: null,
      askedAt: '2026-09-01T12:00:00Z',
    })
    await flushPromises()

    expect(api.askAboutFile).toHaveBeenCalledWith(
      'project', 'repo-a', 123, '/src/first.cs', 'Po co jest ten kawałek?', null)
    expect(wrapper.find('.file-chat-thread').text()).toContain('Odpowiedź na: Po co jest ten kawałek?.')
    // The question box empties, so the next one starts clean.
    expect((wrapper.find('.file-chat textarea').element as HTMLTextAreaElement).value).toBe('')
    expect(wrapper.find('.test-diff').exists()).toBe(true)

    // An answer for the file you just left must not appear over the file you moved to.
    let resolveLate!: (value: unknown) => void
    api.askAboutFile.mockReturnValueOnce(new Promise(resolve => { resolveLate = resolve }))
    await wrapper.find('.file-chat textarea').setValue('A to?')
    await wrapper.find('.file-chat .comment-send').trigger('click')
    await wrapper.find('.next-file-button').trigger('click')
    await flushPromises()
    resolveLate({
      schemaVersion: 2, path: '/src/first.cs', question: 'A to?', selection: null,
      sentences: ['Spóźnione.'], blobId: null, headCommitSha: null, askedAt: '2026-09-01T12:00:00Z',
    })
    await flushPromises()
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('second.cs')
    expect(wrapper.text()).not.toContain('Spóźnione.')
    wrapper.unmount()
  })

  it('toggles the drawer and never opens it by itself over a saved thread', async () => {
    api.fileQuestions.mockResolvedValue([{
      schemaVersion: 2, path: '/src/first.cs', question: 'Wczorajsze?', selection: null,
      sentences: ['Wczorajsza odpowiedź.'], blobId: null, headCommitSha: null,
      askedAt: '2026-09-01T12:00:00Z',
    }])
    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    await wrapper.find('.next-file-button').trigger('click')
    await flushPromises()

    // The thread is loaded, but it must not cover the diff you came to read. The count on
    // the button is what says there is something there.
    expect(wrapper.find('.file-chat').exists()).toBe(false)
    expect(wrapper.find('.ask-button').text()).toContain('(1)')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    await flushPromises()
    expect(wrapper.find('.file-chat').exists()).toBe(true)
    expect(wrapper.find('.file-chat-thread').text()).toContain('Wczorajsza odpowiedź.')

    // The same key is the way back out, and so is Esc.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    await flushPromises()
    expect(wrapper.find('.file-chat').exists()).toBe(false)

    await wrapper.find('.ask-button').trigger('click')
    await flushPromises()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(wrapper.find('.file-chat').exists()).toBe(false)
    // Escape closed the drawer, not the pull request.
    expect(wrapper.find('.diff-toolbar h4').exists()).toBe(true)
    wrapper.unmount()
  })

  it('attaches the snippet the editor reports and sends it with the question', async () => {
    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    await wrapper.find('.next-file-button').trigger('click')
    await flushPromises()

    wrapper.findComponent({ name: 'MonacoDiff' }).vm.$emit('ask', 'var x = 1;')
    await flushPromises()
    expect(wrapper.find('.file-chat-attached').text()).toContain('10 znaków')
    // The cursor lands where the question gets typed.
    expect(document.activeElement).toBe(wrapper.find('.file-chat textarea').element)

    await wrapper.find('.file-chat textarea').setValue('Co to robi?')
    await wrapper.find('.file-chat .comment-send').trigger('click')
    await flushPromises()
    expect(api.askAboutFile).toHaveBeenCalledWith(
      'project', 'repo-a', 123, '/src/first.cs', 'Co to robi?', 'var x = 1;')
    // Spent: the next question is about the file again unless something new is selected.
    expect(wrapper.find('.file-chat-attached').exists()).toBe(false)
    wrapper.unmount()
  })

  // The list carries the quiz as information; nothing calls a pull request done (B-44).
  it('shows the quiz on the list and in the header, and composes nothing on open', async () => {
    api.quizProgress.mockResolvedValue([{ pullRequestId: 123, correct: 2, total: 2 }])
    api.savedQuiz.mockResolvedValue({
      headCommitSha: null, createdAt: '2026-09-01T12:00:00Z', correct: 1, total: 2, passed: false, questions: [],
    })
    const wrapper = mount(App)
    await flushPromises()

    expect(wrapper.find('.pr-progress').text()).toBe('✓ quiz')
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()

    expect(wrapper.find('.pr-header-progress').text()).toBe('Quiz 1 / 2')
    expect(api.composeQuiz).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('offers to compose a quiz from the rail on a small pull request, on a click', async () => {
    api.composeQuiz.mockResolvedValue({
      headCommitSha: null, createdAt: '2026-09-01T12:00:00Z', correct: 0, total: 2, passed: false,
      questions: [
        { id: 'q1', kind: 'intent', question: 'Po co ta zmiana?', files: ['/src/first.cs'], expectedPoints: ['Pierwszy.'], passed: false, attemptCount: 0, lastAttempt: null },
        { id: 'q2', kind: 'domain', question: 'Do czego należą nowe dane?', files: ['/src/second.cs'], expectedPoints: ['Drugi.'], passed: false, attemptCount: 0, lastAttempt: null },
      ],
    })
    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()

    await wrapper.find('.quiz-section .quiz-compose').trigger('click')
    await flushPromises()

    expect(api.composeQuiz).toHaveBeenCalledWith('project', 'repo-a', 123, false)
    expect(wrapper.findAll('.quiz-section .quiz-kind').map(kind => kind.text()))
      .toEqual(['Pytanie 1 z 2 · Cel', 'Pytanie 2 z 2 · Biznes'])
    // B-44: nothing read yet, so the answers wait.
    expect(wrapper.find('.quiz-section .quiz-reveal').exists()).toBe(false)
    expect(wrapper.findAll('.quiz-section .quiz-later')).toHaveLength(2)
    expect(wrapper.find('.quiz-section').text()).not.toContain('Pierwszy.')
    // A file under a question opens it, from the tree.
    await wrapper.findAll('.quiz-section .quiz-files .critical-open')[1]!.trigger('click')
    await flushPromises()
    expect(api.fileDiff.mock.lastCall?.[3]).toBe('/src/second.cs')
    wrapper.unmount()
  })

  it('lists comment threads and jumps to the file a thread is anchored to', async () => {
    api.commentThreads.mockResolvedValue([
      {
        id: 1, status: 'active', filePath: '/src/second.cs', rightLine: 42, leftLine: null, isSystem: false,
        comments: [
          { id: 1, author: 'Jan', content: 'Czy to na pewno tutaj?', commentType: 'text', publishedAt: null },
          { id: 2, author: 'Anna', content: null, commentType: 'text', publishedAt: null },
        ],
      },
      { id: 2, status: null, filePath: null, rightLine: null, leftLine: null, isSystem: false,
        comments: [{ id: 1, author: 'Jan', content: 'Ogólna uwaga.', commentType: 'text', publishedAt: null }] },
    ])

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()

    const locations = wrapper.findAll('.thread-location')
    expect(locations.map(item => item.text())).toEqual(['second.cs:42', 'Cały PR'])
    // A thread with no file has nothing to jump to.
    expect(locations[1]!.attributes('disabled')).toBeDefined()

    // The rail is a summary; the full conversation lives in the comments view. A deleted
    // comment is not part of it — a row saying only that something used to be here broke
    // the conversation up without adding to it.
    await wrapper.find('.comments-open').trigger('click')
    expect(wrapper.text()).not.toContain('komentarz usunięty')
    expect(wrapper.text()).toContain('Czy to na pewno tutaj?')
    expect(wrapper.findAll('.comments-view .thread-comment')).toHaveLength(2)
    await wrapper.find('.comments-close').trigger('click')

    await wrapper.findAll('.thread-location')[0]!.trigger('click')
    await flushPromises()
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('second.cs')
    wrapper.unmount()
  })

  it('opens a thread from the comments view with its date, and counts it in the header', async () => {
    api.commentThreads.mockResolvedValue([
      { id: 1, status: 'active', filePath: '/src/second.cs', rightLine: 42, leftLine: null, isSystem: false, iterationId: null,
        comments: [{ id: 1, author: 'Jan', content: 'Czy to na pewno tutaj?', commentType: 'text', publishedAt: '2026-09-01T12:00:00Z' }] },
      { id: 2, status: 'fixed', filePath: '/src/first.cs', rightLine: 3, leftLine: null, isSystem: false, iterationId: null,
        comments: [{ id: 1, author: 'Anna', content: 'Poprawione.', commentType: 'text', publishedAt: null }] },
    ])

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()

    // The header carries the unresolved count, because the rail is gone in focus mode.
    expect(wrapper.find('.pr-header-comments').text()).toContain('1')

    await wrapper.find('.pr-header-comments').trigger('click')
    expect(wrapper.find('.comments-view').exists()).toBe(true)
    expect(wrapper.find('.thread-date').text()).not.toBe('')

    // The view sits in the same panel as the diff, so it has to close for the file to show.
    const location = wrapper.findAll('.comments-view .thread-location').find(item => item.text().startsWith('second.cs'))!
    await location.trigger('click')
    await flushPromises()
    expect(wrapper.find('.comments-view').exists()).toBe(false)
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('second.cs')
    wrapper.unmount()
  })

  it('hides every write action when the backend has comments switched off', async () => {
    api.config.mockResolvedValue({ commentsEnabled: false })
    api.commentThreads.mockResolvedValue([
      { id: 1, status: 'active', filePath: '/src/first.cs', rightLine: 4, leftLine: null, isSystem: false, iterationId: null,
        comments: [{ id: 1, author: 'Jan', content: 'Do poprawy.', commentType: 'text', publishedAt: null }] },
    ])

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()

    expect(wrapper.find('.pr-workspace').classes()).toContain('pr-workspace--readonly')
    expect(wrapper.find('.pr-header-vote').exists()).toBe(false)
    await wrapper.find('.comments-open').trigger('click')
    expect(wrapper.find('.comments-off').exists()).toBe(true)
    expect(wrapper.find('.thread-new').attributes('disabled')).toBeDefined()

    // Reading is untouched, and a line with no thread no longer offers a box that can only fail.
    expect(wrapper.text()).toContain('Do poprawy.')
    await wrapper.find('.comments-close').trigger('click')
    await wrapper.find('.next-file-button').trigger('click')
    await flushPromises()
    wrapper.findComponent({ name: 'MonacoDiff' }).vm.$emit('openLine', 11)
    await flushPromises()
    expect(wrapper.find('.zone-card--draft').exists()).toBe(false)
    wrapper.unmount()
  })

  it('drops a thread whose every comment was deleted, counters included', async () => {
    api.commentThreads.mockResolvedValue([
      { id: 1, status: 'active', filePath: '/src/first.cs', rightLine: 4, leftLine: null, isSystem: false, iterationId: null,
        comments: [{ id: 1, author: 'Jan', content: 'Do poprawy.', commentType: 'text', publishedAt: null }] },
      // Every comment gone: nothing left to read, so nothing is shown and nothing counted.
      { id: 2, status: 'active', filePath: '/src/first.cs', rightLine: 9, leftLine: null, isSystem: false, iterationId: null,
        comments: [{ id: 1, author: 'Anna', content: null, commentType: 'text', publishedAt: null }] },
    ])

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('.thread-location')).toHaveLength(1)
    // The header counter, the rail and the editor markers all read the same filtered list.
    expect(wrapper.find('.pr-header-comments').text()).toContain('1')
    await wrapper.find('.next-file-button').trigger('click')
    await flushPromises()
    expect(wrapper.findComponent({ name: 'MonacoDiff' }).props('commentLines')).toEqual([4])
    wrapper.unmount()
  })

  it('writes a comment only on the second step and shows what the server returned', async () => {
    const thread = {
      id: 5, status: 'active', filePath: '/src/second.cs', rightLine: 7, leftLine: null, isSystem: false,
      comments: [{ id: 1, author: 'Jan', content: 'Czy to na pewno tutaj?', commentType: 'text', publishedAt: null }],
    }
    api.commentThreads.mockResolvedValue([thread])
    api.replyToThread.mockResolvedValue(thread)

    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c' }))
    await flushPromises()

    expect(wrapper.find('.comments-view').exists()).toBe(true)
    expect(wrapper.find('.comments-counts').text()).toBe('1 aktywnych z 1')

    // Opening a draft sends nothing, and an empty draft cannot be sent.
    await wrapper.find('.thread-actions button').trigger('click')
    expect(api.replyToThread).not.toHaveBeenCalled()
    expect(wrapper.find('.comment-send').attributes('disabled')).toBeDefined()

    await wrapper.find('.comment-draft textarea').setValue('Sprawdziłem, jest dobrze.')
    await wrapper.find('.comment-send').trigger('click')
    await flushPromises()

    expect(api.replyToThread).toHaveBeenCalledWith('project', 'repo-a', 123, 5, 'Sprawdziłem, jest dobrze.')
    // Nothing optimistic: the list is read back from Azure DevOps after the write.
    expect(api.commentThreads).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it('finds comments by content and groups them by file', async () => {
    api.commentThreads.mockResolvedValue([
      { id: 1, status: 'active', filePath: '/src/second.cs', rightLine: 7, leftLine: null, isSystem: false,
        comments: [{ id: 1, author: 'Jan', content: 'Literówka w nazwie.', commentType: 'text', publishedAt: null }] },
      { id: 2, status: 'fixed', filePath: '/tests/third.cs', rightLine: 3, leftLine: null, isSystem: false,
        comments: [{ id: 1, author: 'Anna', content: 'Brakuje przypadku granicznego.', commentType: 'text', publishedAt: null }] },
    ])

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    await wrapper.find('.comments-open').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('.thread-group-head').map(head => head.text()))
      .toEqual(['/src/second.cs', '/tests/third.cs'])

    await wrapper.find('#thread-search').setValue('graniczn')
    expect(wrapper.findAll('.thread--full')).toHaveLength(1)
    expect(wrapper.find('.thread-group-head').text()).toBe('/tests/third.cs')

    await wrapper.find('#thread-search').setValue('')
    await wrapper.findAll('.comments-toolbar .file-filter button')[1]!.trigger('click')
    expect(wrapper.findAll('.thread--full')).toHaveLength(1)
    expect(wrapper.find('.thread-group-head').text()).toBe('/src/second.cs')
    wrapper.unmount()
  })

  it('flags a thread whose code moved on and shows only what changed since it', async () => {
    const withIterations = { ...details, iterations: [{ id: 1, sourceCommitSha: 'a'.repeat(40) }, { id: 3, sourceCommitSha: 'b'.repeat(40) }] }
    api.pullRequests.mockResolvedValue([withIterations])
    api.pullRequest.mockResolvedValue(withIterations)
    api.commentThreads.mockResolvedValue([
      { id: 1, status: 'active', filePath: '/src/first.cs', rightLine: 4, leftLine: null, isSystem: false, iterationId: 1,
        comments: [{ id: 1, author: 'Jan', content: 'Do poprawy.', commentType: 'text', publishedAt: null }] },
      { id: 2, status: 'active', filePath: '/src/second.cs', rightLine: 9, leftLine: null, isSystem: false, iterationId: 3,
        comments: [{ id: 1, author: 'Anna', content: 'Świeża uwaga.', commentType: 'text', publishedAt: null }] },
    ])

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    await wrapper.find('.comments-open').trigger('click')
    await flushPromises()

    // Only the thread left on an older iteration is flagged.
    const moved = wrapper.findAll('.thread-moved')
    expect(moved).toHaveLength(1)
    expect(moved[0]!.text()).toContain('iteracja 1 → 3')

    await wrapper.find('.thread-since').trigger('click')
    await flushPromises()
    expect(api.fileDiff).toHaveBeenCalledWith('project', 'repo-a', 123, '/src/first.cs', 1)
    expect(wrapper.find('.diff-since').exists()).toBe(true)

    // Going back to the whole change asks for the plain diff again.
    await wrapper.find('.diff-since button').trigger('click')
    await flushPromises()
    expect(api.fileDiff).toHaveBeenLastCalledWith('project', 'repo-a', 123, '/src/first.cs', undefined)
    expect(wrapper.find('.diff-since').exists()).toBe(false)
    wrapper.unmount()
  })

  it('starts a line comment from the diff without leaving the diff', async () => {
    const existing = {
      id: 5, status: 'active', filePath: '/src/first.cs', rightLine: 4, leftLine: null, isSystem: false, iterationId: null,
      comments: [{ id: 1, author: 'Jan', content: 'Czy to na pewno tutaj?', commentType: 'text', publishedAt: null }],
    }
    api.commentThreads.mockResolvedValue([existing])
    api.createThread.mockResolvedValue({ ...existing, id: 6, rightLine: 11 })

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    await wrapper.find('.next-file-button').trigger('click')
    await flushPromises()

    const diff = wrapper.findComponent({ name: 'MonacoDiff' })
    // The lines that already carry a thread are handed to the editor as markers.
    expect(diff.props('commentLines')).toEqual([4])

    // The existing thread already has a block between the lines of code.
    expect(diff.props('zoneLines')).toEqual([4])
    expect(wrapper.find('.zone-card').text()).toContain('Czy to na pewno tutaj?')

    // A line without a thread opens a draft in its own block, and the diff stays.
    diff.vm.$emit('openLine', 11)
    await flushPromises()
    expect(diff.props('zoneLines')).toEqual([4, 11])
    expect(wrapper.find('.zone-card--draft').text()).toContain('Nowy komentarz do linii 11')
    expect(wrapper.find('.comments-view').exists()).toBe(false)
    expect(wrapper.find('.test-diff').exists()).toBe(true)
    expect(api.createThread).not.toHaveBeenCalled()

    await wrapper.find('.zone-card--draft textarea').setValue('Tu brakuje sprawdzenia.')
    await wrapper.find('.zone-card--draft .comment-send').trigger('click')
    await flushPromises()
    expect(api.createThread).toHaveBeenCalledWith('project', 'repo-a', 123,
      { content: 'Tu brakuje sprawdzenia.', filePath: '/src/first.cs', line: 11 })
    wrapper.unmount()
  })

  it('marks files that carry comments and resolves a thread from the diff', async () => {
    api.commentThreads.mockResolvedValue([
      { id: 1, status: 'active', filePath: '/src/first.cs', rightLine: 4, leftLine: null, isSystem: false, iterationId: null,
        comments: [{ id: 1, author: 'Jan', content: 'Do poprawy.', commentType: 'text', publishedAt: null }] },
      { id: 2, status: 'fixed', filePath: '/src/first.cs', rightLine: 20, leftLine: null, isSystem: false, iterationId: null,
        comments: [{ id: 1, author: 'Anna', content: 'Już dobrze.', commentType: 'text', publishedAt: null }] },
    ])
    api.setThreadStatus.mockResolvedValue({ id: 1, status: 'fixed' })

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()

    // The tree says which file holds the conversation, before you open anything.
    const badges = wrapper.findAll('.tree-comments')
    expect(badges.some(badge => badge.text() === '💬 2')).toBe(true)

    await wrapper.find('.next-file-button').trigger('click')
    await flushPromises()

    // Both threads are listed above the diff, and only the unresolved one gets a marker.
    expect(wrapper.findAll('.file-thread-chip').map(chip => chip.text()))
      .toEqual(['💬 linia 4', '✓ linia 20'])
    const diff = wrapper.findComponent({ name: 'MonacoDiff' })
    expect(diff.props('commentLines')).toEqual([4])
    expect(diff.props('resolvedLines')).toEqual([20])

    await wrapper.find('.zone-card .thread-resolve').trigger('click')
    await flushPromises()
    expect(api.setThreadStatus).toHaveBeenCalledWith('project', 'repo-a', 123, 1, 'fixed')
    // Nothing optimistic here either: the list is read back afterwards.
    expect(api.commentThreads).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it('replies and resolves in one action, storing the reply first', async () => {
    const thread = {
      id: 7, status: 'active', filePath: null, rightLine: null, leftLine: null, isSystem: false, iterationId: null,
      comments: [{ id: 1, author: 'Jan', content: 'Pytanie.', commentType: 'text', publishedAt: null }],
    }
    api.commentThreads.mockResolvedValue([thread])
    const order: string[] = []
    api.replyToThread.mockImplementation(async () => { order.push('reply'); return thread })
    api.setThreadStatus.mockImplementation(async () => { order.push('resolve'); return thread })

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    await wrapper.find('.comments-open').trigger('click')
    await flushPromises()

    await wrapper.find('.thread-actions button').trigger('click')
    await wrapper.find('.comment-draft textarea').setValue('Poprawione.')
    await wrapper.findAll('.comment-draft button')[1]!.trigger('click')
    await flushPromises()

    expect(order).toEqual(['reply', 'resolve'])
    expect(api.setThreadStatus).toHaveBeenCalledWith('project', 'repo-a', 123, 7, 'fixed')
    wrapper.unmount()
  })

  it('shows the code a comment is anchored to, one diff per commented file', async () => {
    api.commentThreads.mockResolvedValue([
      { id: 1, status: 'active', filePath: '/src/first.cs', rightLine: 3, leftLine: null, isSystem: false, iterationId: null,
        comments: [{ id: 1, author: 'Jan', content: 'Tu.', commentType: 'text', publishedAt: null }] },
      { id: 2, status: 'active', filePath: '/src/first.cs', rightLine: 4, leftLine: null, isSystem: false, iterationId: null,
        comments: [{ id: 1, author: 'Anna', content: 'I tu.', commentType: 'text', publishedAt: null }] },
    ])
    api.fileDiff.mockImplementation(async (_project, _repository, _id, path) => ({
      kind: 'text', path, originalPath: null,
      originalText: 'stare', modifiedText: 'jeden\r\ndwa\r\ntrzy\r\ncztery\r\npięć',
    }))

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    await wrapper.find('.comments-open').trigger('click')
    await flushPromises()

    const snippets = wrapper.findAll('.thread-snippet')
    expect(snippets).toHaveLength(2)
    // Three lines of context plus one after, with CRLF stripped and the anchor marked.
    expect(snippets[0]!.text()).toContain('trzy')
    expect(snippets[0]!.find('.snippet-line--anchor').text()).toBe('3trzy')
    expect(snippets[1]!.find('.snippet-line--anchor').text()).toBe('4cztery')

    // Two threads in one file cost one diff, not two.
    expect(api.fileDiff).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('shows a snippet for every commented file, not only the first twenty', async () => {
    api.commentThreads.mockResolvedValue(Array.from({ length: 25 }, (_, index) => ({
      id: index + 1, status: 'active', filePath: `/src/file${index}.cs`, rightLine: 1, leftLine: null,
      isSystem: false, iterationId: null,
      comments: [{ id: 1, author: 'Jan', content: 'Tu.', commentType: 'text', publishedAt: null }],
    })))
    api.fileDiff.mockImplementation(async (_project, _repository, _id, path) => ({
      kind: 'text', path, originalPath: null, originalText: '', modifiedText: 'jeden',
    }))

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    await wrapper.find('.comments-open').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('.thread-snippet')).toHaveLength(25)
    expect(wrapper.find('.snippet-loading').exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps every conversation between the lines it belongs to, foldable one by one', async () => {
    api.commentThreads.mockResolvedValue([
      { id: 1, status: 'active', filePath: '/src/first.cs', rightLine: 4, leftLine: null, isSystem: false, iterationId: null,
        comments: [{ id: 1, author: 'Jan', content: 'Krotki.', commentType: 'text', publishedAt: null }] },
      { id: 2, status: 'active', filePath: '/src/first.cs', rightLine: 56, leftLine: null, isSystem: false, iterationId: null,
        comments: [{ id: 1, author: 'Anna', content: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx', commentType: 'text', publishedAt: null }] },
    ])

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    await wrapper.find('.next-file-button').trigger('click')
    await flushPromises()
    // Both conversations sit between the lines at once, so nothing has to be hunted for.
    expect(wrapper.findAll('.zone-card')).toHaveLength(2)
    // Nothing is truncated in the code view.
    expect(wrapper.find('.thread-content--clamped').exists()).toBe(false)
    expect(wrapper.findAll('.zone-card .thread-content')[1]!.text().length).toBeGreaterThan(500)

    // A chip still scrolls the editor to its line, and folding one block keeps the rest.
    await wrapper.findAll('.file-thread-chip')[1]!.trigger('click')
    await flushPromises()
    expect(revealed.at(-1)).toBe(56)
    await wrapper.findAll('.zone-head')[1]!.trigger('click')
    expect(wrapper.findAll('.zone-card .thread-content')).toHaveLength(1)

    // Hiding takes every block out of the code, and a chip brings them back.
    await wrapper.find('.comments-toggle').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.zone-card')).toHaveLength(0)
    expect(wrapper.find('.comments-toggle').text()).toBe('Pokaż komentarze (2)')
    await wrapper.findAll('.file-thread-chip')[0]!.trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.zone-card')).toHaveLength(2)
    wrapper.unmount()
  })

  it('edits and deletes only your own comment, and deleting takes two steps', async () => {
    const thread = {
      id: 5, status: 'active', filePath: '/src/first.cs', rightLine: 4, leftLine: null, isSystem: false, iterationId: null,
      comments: [
        { id: 1, author: 'Jan', content: 'Cudze.', commentType: 'text', publishedAt: null, authorId: 'JAN', isMine: false },
        { id: 2, author: 'Ja', content: 'Moje.', commentType: 'text', publishedAt: null, authorId: 'ME', isMine: true },
      ],
    }
    api.commentThreads.mockResolvedValue([thread])
    api.editComment.mockResolvedValue(thread)
    api.deleteComment.mockResolvedValue(thread)

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    await wrapper.find('.next-file-button').trigger('click')
    await flushPromises()

    // Only the comment that is mine offers the buttons; the other one has none.
    expect(wrapper.findAll('.comment-own-actions')).toHaveLength(1)

    await wrapper.findAll('.comment-own-actions button')[0]!.trigger('click')
    await wrapper.find('.zone-card textarea').setValue('Moje, poprawione.')
    await wrapper.find('.comment-send').trigger('click')
    await flushPromises()
    expect(api.editComment).toHaveBeenCalledWith('project', 'repo-a', 123, 5, 2, 'Moje, poprawione.')

    // Delete asks first: the tombstone stays in Azure DevOps forever.
    await wrapper.findAll('.comment-own-actions button')[1]!.trigger('click')
    expect(api.deleteComment).not.toHaveBeenCalled()
    expect(wrapper.find('.comment-own-actions').text()).toContain('Usunąć na stałe?')
    await wrapper.find('.comment-delete').trigger('click')
    await flushPromises()
    expect(api.deleteComment).toHaveBeenCalledWith('project', 'repo-a', 123, 5, 2)
    // A successful write must leave the buttons usable — reloading the threads bumps the
    // request id, which used to disable them permanently.
    expect(wrapper.find('.thread-resolve').attributes('disabled')).toBeUndefined()
    wrapper.unmount()
  })

  it('ignores a late PR list from the previously selected repository', async () => {
    let resolveOld!: (value: typeof details[]) => void
    const oldResponse = new Promise<typeof details[]>(resolve => { resolveOld = resolve })
    api.repositories.mockResolvedValue([
      { id: 'repo-a', name: 'Repo A' },
      { id: 'repo-b', name: 'Repo B' },
    ])
    api.pullRequests.mockImplementation((_project, repository) => repository === 'repo-a'
      ? oldResponse
      : Promise.resolve([{ ...details, id: 456, title: 'Current repo PR' }]))

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.findAll('select')[1]!.setValue('repo-a')
    await wrapper.findAll('select')[1]!.setValue('repo-b')
    await flushPromises()
    expect(wrapper.find('.pr-row').text()).toContain('Current repo PR')

    resolveOld([details])
    await flushPromises()
    expect(wrapper.findAll('.pr-row')).toHaveLength(1)
    expect(wrapper.find('.pr-row').text()).toContain('Current repo PR')
    wrapper.unmount()
  })

  // Every AI run is money, so it is spent on a click and never on opening a screen.
  it('runs Summary only on click and shows the context limitation', async () => {
    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()

    expect(api.generateSummary).not.toHaveBeenCalled()
    await wrapper.find('.summary-button').trigger('click')
    await flushPromises()

    expect(api.generateSummary).toHaveBeenCalledExactlyOnceWith('project', 'repo-a', 123)
    expect(wrapper.find('.summary-text').text()).toBe('Zmieniono przepływ faktur. Dodano testy.')
    expect(wrapper.find('.summary-report').text()).toContain('2 / 3 plików z diffem')
    expect(wrapper.find('.summary-omissions').text()).toContain('/tests/third.cs')
    expect(wrapper.find('.summary-omissions').text()).toContain('limit na plik')
    wrapper.unmount()
  })

  it('shows an analysis error and ignores a late result after changing PR', async () => {
    let resolveOld!: (value: unknown) => void
    api.generateSummary.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve }))
    api.pullRequests.mockResolvedValue([details, { ...details, id: 456, title: 'Another PR' }])
    api.pullRequest.mockImplementation(async (_project, _repo, id) => ({ ...details, id }))

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.findAll('.pr-row')[0]!.trigger('click')
    await flushPromises()
    await wrapper.find('.summary-button').trigger('click')
    expect(wrapper.find('.summary-button').attributes('disabled')).toBeDefined()
    await wrapper.find('.back-button').trigger('click')
    await wrapper.findAll('.pr-row')[1]!.trigger('click')
    await flushPromises()
    resolveOld({ summary: 'Old PR summary' })
    await flushPromises()
    expect(wrapper.find('.summary-text').exists()).toBe(false)

    api.generateSummary.mockRejectedValueOnce(new Error('AI CLI timed out.'))
    await wrapper.find('.summary-button').trigger('click')
    await flushPromises()
    expect(wrapper.find('.summary-section [role="alert"]').text()).toContain('AI CLI timed out.')
    // The tree is still there, which is what "the proposal is unavailable" has to mean.
    expect(wrapper.findAll('.changed-files li').length).toBeGreaterThan(0)
    wrapper.unmount()
  })

  it('narrows the tree and the diff to the files changed after an iteration', async () => {
    api.pullRequest.mockResolvedValue(withIterations)
    api.changedPathsSince.mockResolvedValue(['/src/second.cs'])

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()

    // Only iteration 1 is offered: comparing the newest iteration with itself shows nothing.
    const options = wrapper.findAll('#iteration-filter option')
    expect(options.map(option => option.text())).toEqual([
      'Z całego PR', expect.stringContaining('Po aktualizacji 1'),
    ])
    expect(options[1]!.text()).toContain('First change')

    await wrapper.find('#iteration-filter').setValue('1')
    await flushPromises()
    expect(api.changedPathsSince).toHaveBeenCalledWith('project', 'repo-a', 123, 1)
    expect(wrapper.findAll('.changed-files li')).toHaveLength(1)
    expect(wrapper.text()).toContain('Zmienione po aktualizacji 1: 1 z 3')

    // Opening from the narrowed tree shows what arrived after that iteration, not the whole file.
    await wrapper.findAll('.changed-files li button')[0]!.trigger('click')
    await flushPromises()
    expect(api.fileDiff).toHaveBeenCalledWith('project', 'repo-a', 123, '/src/second.cs', 1)
    expect(wrapper.find('.diff-since').text()).toContain('od iteracji 1')

    // ...and the way back to the whole diff stays one click away, filter still on.
    await wrapper.find('.diff-since button').trigger('click')
    await flushPromises()
    expect(api.fileDiff).toHaveBeenLastCalledWith('project', 'repo-a', 123, '/src/second.cs', undefined)
    expect(wrapper.findAll('.changed-files li')).toHaveLength(1)

    await wrapper.find('#iteration-filter').setValue('')
    await flushPromises()
    expect(wrapper.findAll('.changed-files li')).toHaveLength(3)
    wrapper.unmount()
  })

  it('leaves the list whole and says so when the iteration filter fails', async () => {
    api.pullRequest.mockResolvedValue(withIterations)
    api.changedPathsSince.mockRejectedValue(new Error('That iteration is no longer available.'))

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    await wrapper.find('#iteration-filter').setValue('1')
    await flushPromises()

    expect(wrapper.find('.file-list-pane [role="alert"]').text())
      .toContain('That iteration is no longer available.')
    expect(wrapper.findAll('.changed-files li')).toHaveLength(3)
    expect((wrapper.find('#iteration-filter').element as HTMLSelectElement).value).toBe('')
    wrapper.unmount()
  })

  it('drops a late path list from the iteration filter of the previous PR', async () => {
    let resolveOld!: (value: unknown) => void
    api.changedPathsSince.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve }))
    api.pullRequests.mockResolvedValue([details, { ...details, id: 456, title: 'Another PR' }])
    api.pullRequest.mockImplementation(async (_project, _repo, id) => ({ ...withIterations, id }))

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.findAll('.pr-row')[0]!.trigger('click')
    await flushPromises()
    await wrapper.find('#iteration-filter').setValue('1')
    await wrapper.find('.back-button').trigger('click')
    await wrapper.findAll('.pr-row')[1]!.trigger('click')
    await flushPromises()
    resolveOld(['/src/second.cs'])
    await flushPromises()

    expect(wrapper.findAll('.changed-files li')).toHaveLength(3)
    expect((wrapper.find('#iteration-filter').element as HTMLSelectElement).value).toBe('')
    wrapper.unmount()
  })
})

describe('Skróty klawiszowe', () => {
  // Attached to the document on purpose: the keydown listener lives on window, and a
  // detached tree never propagates events to it — which would make these tests vacuous.
  async function openFirstFile() {
    const wrapper = mount(App, { attachTo: document.body })
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    await wrapper.find('.next-file-button').trigger('click')
    await flushPromises()
    return wrapper
  }

  function press(key: string, target: EventTarget = window) {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  }

  it('marks the open file and moves to the next one on "m"', async () => {
    const wrapper = await openFirstFile()
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('first.cs')
    expect(wrapper.text()).toContain('0 / 3 obejrzanych')

    press('m')
    await flushPromises()

    expect(wrapper.text()).toContain('1 / 3 obejrzanych')
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('second.cs')
    wrapper.unmount()
  })

  it('ignores shortcuts while the file search has focus', async () => {
    const wrapper = await openFirstFile()
    const search = wrapper.find('#file-search').element

    press('m', search)
    await flushPromises()

    expect(wrapper.text()).toContain('0 / 3 obejrzanych')
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('first.cs')

    // Same key from a non-typing element must still work — otherwise the assertion
    // above would pass simply because the event never reached the window listener.
    press('m', wrapper.find('.diff-panel').element)
    await flushPromises()
    expect(wrapper.text()).toContain('1 / 3 obejrzanych')
    wrapper.unmount()
  })

  it('walks the visible file list with j and k', async () => {
    const wrapper = await openFirstFile()

    press('j')
    await flushPromises()
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('second.cs')

    press('k')
    await flushPromises()
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('first.cs')
    wrapper.unmount()
  })

  it('goes to the description and back to the file that was open', async () => {
    const wrapper = await openFirstFile()
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('first.cs')

    press('o')
    await flushPromises()

    // The way back has to be visible, not only bound to a key.
    expect(wrapper.find('.pr-briefing').exists()).toBe(true)
    expect(wrapper.find('.briefing-back').text()).toContain('first.cs')

    press('o')
    await flushPromises()
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('first.cs')
    wrapper.unmount()
  })

  it('returns to the file by clicking the button in the description', async () => {
    const wrapper = await openFirstFile()
    press('o')
    await flushPromises()

    await wrapper.find('.briefing-back').trigger('click')
    await flushPromises()

    expect(wrapper.find('.diff-toolbar h4').text()).toBe('first.cs')
    wrapper.unmount()
  })

  it('separates file navigation from change navigation in the readbar', async () => {
    const wrapper = await openFirstFile()
    const labels = wrapper.findAll('.diff-actions-label').map(node => node.text())
    expect(labels).toEqual(['Plik', 'Zmiana'])

    // The first pair walks files; the second pair walks hunks inside the open file.
    const buttons = wrapper.findAll('.diff-actions button')
    expect(buttons[0]!.attributes('disabled')).toBeDefined()   // first file, nothing before it
    await buttons[1]!.trigger('click')
    await flushPromises()
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('second.cs')

    await buttons[0]!.trigger('click')
    await flushPromises()
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('first.cs')
    wrapper.unmount()
  })

  it('peels one layer at a time on Escape instead of leaving the PR', async () => {
    api.commentThreads.mockResolvedValue([])
    const wrapper = await openFirstFile()
    wrapper.findComponent({ name: 'MonacoDiff' }).vm.$emit('openLine', 11)
    await flushPromises()
    const draft = wrapper.find('.zone-card--draft textarea')
    expect(draft.exists()).toBe(true)

    // From inside the draft box, because that is where the key is reached for.
    press('Escape', draft.element)
    await flushPromises()
    expect(wrapper.find('.zone-card--draft').exists()).toBe(false)
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('first.cs')

    // Only once nothing is left to close does Escape leave the pull request.
    press('Escape')
    await flushPromises()
    expect(wrapper.find('.pr-row').exists()).toBe(true)
    wrapper.unmount()
  })

  it('hands the diff a usages source bound to this pull request and file', async () => {
    api.commentThreads.mockResolvedValue([])
    api.codeUsages.mockResolvedValue({ mode: 'semantic', declarations: [], skippedFiles: 0 })
    api.codeSource.mockResolvedValue('class Other { }')
    const wrapper = await openFirstFile()
    const usages = wrapper.findComponent({ name: 'MonacoDiff' }).props('usages')
    const signal = new AbortController().signal

    await usages.load(signal)
    expect(await usages.source('/src/Other.cs', signal)).toBe('class Other { }')

    expect(api.codeUsages).toHaveBeenCalledWith('project', 'repo-a', 123, '/src/first.cs', signal)
    expect(api.codeSource).toHaveBeenCalledWith('project', 'repo-a', 123, '/src/Other.cs', signal)
    wrapper.unmount()
  })

  it('leaves Escape to an open usages peek inside the editor', async () => {
    api.commentThreads.mockResolvedValue([])
    const wrapper = await openFirstFile()
    const editorNode = document.createElement('div')
    editorNode.className = 'monaco-editor'
    const peek = document.createElement('div')
    peek.className = 'peekview-widget'
    const peekTree = document.createElement('div')
    peek.appendChild(peekTree)
    editorNode.appendChild(peek)
    wrapper.find('.test-diff').element.appendChild(editorNode)

    press('Escape', peekTree)
    await flushPromises()
    expect(wrapper.find('.diff-toolbar h4').text()).toBe('first.cs')

    // Once the peek is closed, Escape is the page's again.
    peek.remove()
    press('Escape', editorNode)
    await flushPromises()
    expect(wrapper.find('.diff-toolbar h4').exists()).toBe(false)
    wrapper.unmount()
  })

  it('stops listening once the app is unmounted', async () => {
    const wrapper = await openFirstFile()
    wrapper.unmount()

    // A leaked capture-phase listener would throw or mutate state after teardown.
    expect(() => press('m')).not.toThrow()
  })
})


// Closing a review round means going back to your own remarks, so the comments view can show
// exactly those. "Mine" is the thread I started, not every thread I happen to have typed in.
describe('moje nierozwiązane wątki', () => {
  const mine = (id: number, path: string, status: string, isMine: boolean, iterationId: number | null = null) => ({
    id, status, filePath: path, rightLine: 4, leftLine: null, isSystem: false, iterationId,
    comments: [
      { id: id * 10, author: isMine ? 'Ja' : 'Anna', content: `Uwaga ${id}.`, commentType: 'text', publishedAt: null, authorId: isMine ? 'ME' : 'ANNA', isMine },
      { id: id * 10 + 1, author: 'Ja', content: 'Dopisek.', commentType: 'text', publishedAt: null, authorId: 'ME', isMine: true },
    ],
  })

  it('shows only the unresolved threads I started, with the answered code first', async () => {
    const withIterations = { ...details, iterations: [{ id: 1, sourceCommitSha: 'a'.repeat(40) }, { id: 2, sourceCommitSha: 'b'.repeat(40) }] }
    api.pullRequests.mockResolvedValue([withIterations])
    api.pullRequest.mockResolvedValue(withIterations)
    api.commentThreads.mockResolvedValue([
      mine(1, '/src/first.cs', 'active', true),                 // mine, open, code has not moved
      mine(2, '/src/second.cs', 'fixed', true),                 // mine, already resolved
      mine(3, '/tests/third.cs', 'active', false),              // somebody else's, though I replied in it
      mine(4, '/src/second.cs', 'active', true, 1),             // mine, open, author pushed after it
    ])

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    await wrapper.find('.comments-open').trigger('click')
    await flushPromises()

    await wrapper.findAll('.comments-toolbar .file-filter button')[2]!.trigger('click')

    expect(wrapper.findAll('.thread--full')).toHaveLength(2)
    // The file where the author already answered in code is the one to look at first.
    expect(wrapper.findAll('.thread-group-head').map(head => head.text()))
      .toEqual(['/src/second.cs', '/src/first.cs'])
    wrapper.unmount()
  })

  it('does not offer the filter when the identity probe told us nothing', async () => {
    // Nothing in this thread is mine, not even the reply, which is what a failed identity
    // probe looks like from here.
    api.commentThreads.mockResolvedValue([{
      id: 1, status: 'active', filePath: '/src/first.cs', rightLine: 4, leftLine: null, isSystem: false, iterationId: null,
      comments: [{ id: 10, author: 'Anna', content: 'Uwaga.', commentType: 'text', publishedAt: null, authorId: 'ANNA', isMine: false }],
    }])

    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    await wrapper.find('.comments-open').trigger('click')
    await flushPromises()

    // Every comment would say "not mine", so the filter could only ever show an empty list.
    expect(wrapper.findAll('.comments-toolbar .file-filter button')).toHaveLength(2)
    wrapper.unmount()
  })
})

describe('PR header actions', () => {
  async function openPr(pr: object) {
    api.pullRequest.mockResolvedValue(pr)
    const wrapper = mount(App)
    await flushPromises()
    await wrapper.find('.pr-row').trigger('click')
    await flushPromises()
    return wrapper
  }

  it('sets waiting for author and takes it back', async () => {
    api.setVote.mockImplementation(async (_project, _repository, _id, vote) => ({ name: 'Ja', vote, isMine: true }))
    const wrapper = await openPr({ ...details, reviewers: [{ name: 'Jan', vote: 10 }] })
    const vote = () => wrapper.find('.pr-header-vote')
    expect(vote().attributes('aria-pressed')).toBe('false')

    await vote().trigger('click')
    await flushPromises()
    expect(api.setVote).toHaveBeenLastCalledWith('project', 'repo-a', 123, -5)
    expect(vote().attributes('aria-pressed')).toBe('true')
    expect(wrapper.text()).toContain('Ja · Czeka na autora')

    await vote().trigger('click')
    await flushPromises()
    expect(api.setVote).toHaveBeenLastCalledWith('project', 'repo-a', 123, 0)
    expect(vote().attributes('aria-pressed')).toBe('false')
    wrapper.unmount()
  })

  it('drops a vote answer that arrives after leaving the pull request', async () => {
    let answer!: (value: unknown) => void
    api.setVote.mockReturnValue(new Promise(resolve => { answer = resolve }))
    const wrapper = await openPr(details)

    await wrapper.find('.pr-header-vote').trigger('click')
    await wrapper.find('.back-button').trigger('click')
    answer({ name: 'Ja', vote: -5, isMine: true })
    await flushPromises()

    expect(details.reviewers).toEqual([])
    wrapper.unmount()
  })

  it('copies the link to the pull request', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const url = 'https://dev.azure.com/org/Project/_git/Repo%20A/pullrequest/123'
    const wrapper = await openPr({ ...details, webUrl: url })

    const link = wrapper.find('.pr-header-link')
    await link.trigger('click')
    await flushPromises()

    expect(writeText).toHaveBeenCalledWith(url)
    expect(link.text()).toContain('Skopiowano')
    wrapper.unmount()
  })
})