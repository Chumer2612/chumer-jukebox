import asyncio
import os
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

async def main():
    logger.info("Worker started.")
    while True:
        # TODO: Implement worker tasks (cleanups, timeouts)
        await asyncio.sleep(60)

if __name__ == "__main__":
    asyncio.run(main())
