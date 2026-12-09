/** Reports invalid scene state transitions or frame scope mismatches. */
export class SceneStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SceneStateError";
  }
}
