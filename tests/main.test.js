import path from 'node:path'
import url from 'node:url'
import {promises as fs} from 'node:fs'
import {
  run,
  releasepostDownload,
  releasepostVersion,
  releasepostExtract,
} from 'src/main'
import {ExitCode} from '@actions/core'
import {load as loadYaml} from 'js-yaml'

const directory = path.dirname(url.fileURLToPath(import.meta.url))

const cachePath = path.join(directory, 'CACHE')
const temporaryPath = path.join(directory, 'TEMP')
// Set temp and tool directories before importing (used to set global state)
process.env['RUNNER_TEMP'] = temporaryPath
process.env['RUNNER_TOOL_CACHE'] = cachePath
// Collect addPath() calls in a file: without GITHUB_PATH, @actions/core prints
// the disabled ::add-path:: command, which fails any workflow step running the tests
await fs.mkdir(temporaryPath, {recursive: true})
const githubPathFile = path.join(temporaryPath, 'GITHUB_PATH')
await fs.writeFile(githubPathFile, '')
process.env['GITHUB_PATH'] = githubPathFile

// Read action.yaml file to get the version
const actionYaml = loadYaml(
  await fs.readFile(path.join(directory, '../action.yaml'))
)
const version = actionYaml.inputs.version.default
const versionWithoutV = version.slice(1)

process.env['INPUT_VERSION'] = version
const originalPlatform = process.platform
const originalArch = process.arch

const restorePlatformArch = () => {
  Object.defineProperties(process, {
    platform: {
      value: originalPlatform,
    },
    arch: {
      value: originalArch,
    },
  })
}
const fakePlatformArch = fakePlatform => {
  Object.defineProperties(process, {
    platform: {
      value: fakePlatform,
    },
    arch: {
      value: 'x64',
    },
  })
}

describe('main', () => {
  it('run', async () => {
    await run()
    const file = path.join(
      cachePath,
      'releasepost',
      versionWithoutV,
      process.arch,
      'releasepost'
    )
    const fileStat = await fs.stat(file)
    expect(fileStat.isFile()).toBe(true)
    expect(process.exitCode).toBe(ExitCode.Success)
  })

  it('unknown extract', async () => {
    await expect(
      releasepostExtract('/tmp/foo', 'foo.bar')
    ).rejects.toThrowErrorMatchingInlineSnapshot(
      `"Unsupported archive type: foo.bar"`
    )
  })

  it('releasepost not found', async () => {
    const path = process.env['PATH']
    process.env['PATH'] = ''
    await expect(
      releasepostVersion()
    ).rejects.toThrowErrorMatchingInlineSnapshot(
      `"Unable to locate executable file: releasepost. Please verify either the file path exists or the file can be found within a directory specified by the PATH environment variable. Also check the file mode to verify the file is executable."`
    )
    process.env['PATH'] = path
  })

  it('linux should download', async () => {
    fakePlatformArch('linux')
    await releasepostDownload()
    const file = path.join(
      cachePath,
      'releasepost',
      versionWithoutV,
      process.arch,
      'releasepost'
    )
    const fileStat = await fs.stat(file)
    expect(fileStat.isFile()).toBe(true)
    restorePlatformArch()
  })

  it('windows should download', async () => {
    fakePlatformArch('win32')
    await releasepostDownload()
    const file = path.join(
      cachePath,
      'releasepost',
      versionWithoutV,
      process.arch,
      'releasepost.exe'
    )
    const fileStat = await fs.stat(file)
    expect(fileStat.isFile()).toBe(true)
    restorePlatformArch()
  })

  it('darwin should download', async () => {
    fakePlatformArch('darwin')
    await releasepostDownload()
    const file = path.join(
      cachePath,
      'releasepost',
      versionWithoutV,
      process.arch,
      'releasepost'
    )
    const fileStat = await fs.stat(file)
    expect(fileStat.isFile()).toBe(true)
    restorePlatformArch()
  })
})

afterAll(async () => {
  await fs.rm(temporaryPath, {recursive: true})
  await fs.rm(cachePath, {recursive: true})
})
