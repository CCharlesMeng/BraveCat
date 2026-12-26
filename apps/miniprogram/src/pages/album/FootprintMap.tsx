import { useState } from 'react'
import { Text, View } from '@tarojs/components'
import {
  ATLAS_MAP_SRC,
  ATLAS_REGIONS,
  atlasRegionOf,
  type Footprints,
} from '@bravecat/core/footprints'

export default function FootprintMap({ progress, onOpen }: {
  progress: Footprints
  onOpen: (id: string) => void
}) {
  const groups = ATLAS_REGIONS.map(region => {
    const places = progress.places.filter(place => atlasRegionOf(place.id) === region.id)
    const visited = places.filter(place => place.visited).length
    return { ...region, places, visited }
  })
  const [selected, setSelected] = useState(() => (
    groups.find(group => group.visited)?.id ?? groups[0].id
  ))
  const [expanded, setExpanded] = useState('')
  const current = groups.find(group => group.id === selected) ?? groups[0]

  return (
    <View className="atlas">
      <View className="atlas-heading">
        <Text>足迹地图</Text>
        <Text>到访 {progress.visited} / {progress.places.length}　相遇 {progress.collected} / {progress.total}</Text>
      </View>
      <View className="atlas-paper">
        <View className="atlas-world" style={{ backgroundImage: `url("${ATLAS_MAP_SRC}")` }} />
        {groups.map(group => (
          <View
            key={group.id}
            aria-role="button"
            aria-label={`${group.name}，已到访 ${group.visited} 个地点，共 ${group.places.length} 个地点`}
            className={`atlas-pin${group.visited ? ' visited' : ''}${current.id === group.id ? ' selected' : ''}`}
            style={{ left: `${group.x}%`, top: `${group.y}%` }}
            onClick={() => {
              setSelected(group.id)
              setExpanded('')
            }}
          >
            <Text>{group.name}</Text>
            <Text>{group.visited} / {group.places.length}</Text>
          </View>
        ))}
      </View>
      <Text className="atlas-caption">
        点选地图上的分区，翻看小猫从那里寄来的信。
      </Text>
      <View className="atlas-heading">
        <Text>{current.name}</Text>
        <Text>相遇进度</Text>
      </View>
      {current.places.map(place => (
        <View key={place.id} className={`atlas-place${place.visited ? ' visited' : ''}`}>
          <View
            className="atlas-line"
            aria-role={place.visited ? 'button' : undefined}
            onClick={() => {
              if (place.visited) setExpanded(expanded === place.id ? '' : place.id)
            }}
          >
            <Text className="atlas-name">{place.name}</Text>
            {place.visited ? (
              <View className="atlas-progress">
                <Text>{place.collected} / {place.total}</Text>
                <Text>{expanded === place.id ? '收起' : '看信'}</Text>
              </View>
            ) : <Text className="atlas-pending">还没去过</Text>}
          </View>
          {expanded === place.id && place.cardIds.map((id, index) => (
            <View
              key={id}
              className="atlas-letter"
              aria-role="button"
              onClick={() => onOpen(id)}
            >
              <Text>{place.cardLabels[index]}</Text>
              {progress.surpriseIds.has(id) && <Text className="reunion-mark">重游惊喜</Text>}
              <Text>打开 ›</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  )
}
