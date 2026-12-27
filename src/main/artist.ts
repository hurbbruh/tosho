import type { ArtistProfile } from '../shared/types'
import {
  composeArtistProfile,
  fetchSpotifyArtist,
  fetchWikipediaArtistSummary
} from '../shared/artistInfo'
import { getArtistInfo2 } from './navidrome'

export async function getArtistProfile(input: {
  id: string
  name: string
  clientId: string
  clientSecret: string
}): Promise<ArtistProfile> {
  const name = input.name.trim()
  const [spotifyResult, wikiResult, serverResult] = await Promise.allSettled([
    fetchSpotifyArtist(name, input.clientId, input.clientSecret),
    fetchWikipediaArtistSummary(name),
    input.id ? getArtistInfo2(input.id) : Promise.resolve(null)
  ])

  const server =
    serverResult.status === 'fulfilled' && serverResult.value
      ? {
          biography: serverResult.value.biography,
          imageUrl: serverResult.value.imageUrl,
          externalUrl: serverResult.value.externalUrl
        }
      : null

  return composeArtistProfile({
    name,
    spotify: spotifyResult.status === 'fulfilled' ? spotifyResult.value : null,
    wiki: wikiResult.status === 'fulfilled' ? wikiResult.value : null,
    server
  })
}
