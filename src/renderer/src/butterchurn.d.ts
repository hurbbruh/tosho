declare module 'butterchurn' {
  export interface ButterchurnVisualizer {
    render(): void
    loadPreset(preset: unknown, blendSeconds: number): Promise<void> | void
    setRendererSize(width: number, height: number): void
    connectAudio(node: AudioNode): void
  }
  const butterchurn: {
    createVisualizer(
      context: BaseAudioContext,
      canvas: HTMLCanvasElement,
      options: { width: number; height: number; pixelRatio?: number; onlyUseWASM?: boolean }
    ): ButterchurnVisualizer
  }
  export default butterchurn
}

declare module 'butterchurn-presets/dist/minimal.min.js' {
  const presets: Record<string, unknown>
  export default presets
}

declare module 'butterchurn-presets/dist/base.min.js' {
  const presets: Record<string, unknown>
  export default presets
}

declare module 'butterchurn-presets/dist/extra.min.js' {
  const presets: Record<string, unknown>
  export default presets
}

declare module 'butterchurn-presets/dist/image.min.js' {
  const presets: Record<string, unknown>
  export default presets
}

declare module 'butterchurn-presets/dist/md1.min.js' {
  const presets: Record<string, unknown>
  export default presets
}

declare module 'butterchurn-presets/dist/nonMinimal.min.js' {
  const presets: Record<string, unknown>
  export default presets
}
