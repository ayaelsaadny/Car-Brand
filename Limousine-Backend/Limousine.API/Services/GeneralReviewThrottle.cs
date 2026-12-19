using System;
using System.Collections.Concurrent;
using System.Collections.Generic;

namespace Limousine.API.Services
{
    /// <summary>
    /// Slows down spam on the general review link: a few reviews per hour from one device.
    /// Kept in memory, so it resets when the site restarts.
    /// </summary>
    public static class GeneralReviewThrottle
    {
        private const int MaxPerWindow = 5;
        private static readonly TimeSpan Window = TimeSpan.FromHours(1);
        private static readonly ConcurrentDictionary<string, Queue<DateTime>> Hits = new();

        public static bool TryAcquire(string key)
        {
            var now = DateTime.UtcNow;
            if (Hits.Count > 5000)
            {
                Prune(now);
            }

            var queue = Hits.GetOrAdd(key, _ => new Queue<DateTime>());
            lock (queue)
            {
                while (queue.Count > 0 && now - queue.Peek() > Window)
                {
                    queue.Dequeue();
                }

                if (queue.Count >= MaxPerWindow)
                {
                    return false;
                }

                queue.Enqueue(now);
                return true;
            }
        }

        private static void Prune(DateTime now)
        {
            foreach (var pair in Hits)
            {
                lock (pair.Value)
                {
                    while (pair.Value.Count > 0 && now - pair.Value.Peek() > Window)
                    {
                        pair.Value.Dequeue();
                    }

                    if (pair.Value.Count == 0)
                    {
                        Hits.TryRemove(pair.Key, out _);
                    }
                }
            }
        }
    }
}
