import {pool} from "../index.ts";
import path from "node:path";
import { dirname } from "node:path";
import { promises } from "node:fs";
import { fileURLToPath } from "node:url";
import executeSQLFilesInOrder from "./execute_sql_files.ts";

(async function createDatabase() {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = dirname(__filename);
  console.log(__dirname);


  const fileNames = [
                  `create-db`,
                  `create-schema`,
                  `create-table-players`,
                  `create-table-games`,
                  `create-table-pieces`,
                  `create-table-invitations`,
                  `create-table-lobby-messages`,
                  `create-table-game-messages`,
                  `create-table-direct-messages`
                ];

  const filePaths = fileNames.map((file) => {
    return __dirname + `/create/` + file;
  });

  executeSQLFilesInOrder(filePaths);
})();

// await createDatabase();
