/**
 * Whether the app runs from its own folder on the learner's computer. That is what the settings page means when
 * it names the files in that folder and offers the app to other devices at home or over the internet, so those
 * parts are left out once a program that serves the app some other way has said so, before the app starts.
 */
let ownFolder = true

export function servedWithoutOwnFolder() {
  ownFolder = false
}

export function runsFromOwnFolder() {
  return ownFolder
}
