import type { ListrTask } from '@root'
import { Listr, delay } from '@root'
import type { MockProcessOutput } from '@tests/utils'
import { expectProcessOutputToMatchSnapshot, mockProcessOutput, unmockProcessOutput } from '@tests/utils'

describe('concurrency', () => {
  const output: MockProcessOutput = {} as MockProcessOutput

  beforeEach(async() => {
    mockProcessOutput(output)
  })

  afterEach(async() => {
    unmockProcessOutput(output)
    jest.clearAllMocks()
  })

  const tasks: ListrTask<any, any>[] = [
    {
      title: '1',
      task: async(): Promise<void> => {
        await delay(50)
      }
    },

    {
      title: '2',
      task: async(): Promise<void> => {
        await delay(19)
      }
    },

    {
      title: '3',
      task: async(): Promise<void> => {
        await delay(9)
      }
    },

    {
      title: '4',
      task: async(): Promise<void> => {
        await delay(0)
      }
    }
  ]

  it('should run tasks in parallel', async() => {
    await new Listr(tasks, { concurrent: true, renderer: 'test' }).run()

    expectProcessOutputToMatchSnapshot(output, 'WKPv1yKZBa2LY7IStPAL9emHNpaTSsQQ')
  })

  it.each([1, 2, 3, 4])('should limit the concurrency: %d', async(concurrent) => {
    await new Listr(tasks, { concurrent, renderer: 'test' }).run()
  })

  it('should run tasks sequentially', async() => {
    await new Listr(tasks, { concurrent: false, renderer: 'test' }).run()

    expectProcessOutputToMatchSnapshot(output, 'wqpFCLvXmbjnc3DNDBL76AWAK8uxEHlo')
  })

  it('should run every task after a concurrent failure and reject with the failure', async() => {
    const started: number[] = []
    const listr = new Listr(
      Array.from({ length: 12 }, (_, index) => ({
        title: `${index}`,
        task: async(): Promise<void> => {
          started.push(index)
          await delay(index === 4 ? 5 : 40)

          if (index === 4) {
            throw new Error('502')
          }
        }
      })),
      { concurrent: 6, renderer: 'silent' }
    )

    await expect(listr.run()).rejects.toThrow('502')
    expect(started.sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, index) => index))
  })

  it('should check enabled once per task for a concurrent list', async() => {
    const checks = new Map<number, number>()

    await new Listr(
      Array.from({ length: 12 }, (_, index) => ({
        title: `${index}`,
        enabled: async(): Promise<boolean> => {
          checks.set(index, (checks.get(index) ?? 0) + 1)

          return true
        },
        task: async(): Promise<void> => {
          await delay(5)
        }
      })),
      { concurrent: 6, renderer: 'silent' }
    ).run()

    expect([...checks.values()]).toEqual(Array(12).fill(1))
  })
})
