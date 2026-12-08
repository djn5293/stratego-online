import {pool} from "../index.ts";
import path from "node:path";
import { dirname } from "node:path";
import { promises } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * Actually executes every file necessary, and in the correct order
 * @pre all files in the fileOrder must be in order
 * @param filePaths - an array of all the paths to each file, minus the .sql extension.
 */
async function executeSQLFilesInOrder(filePaths:string[]) {
  for(const file of filePaths){
    await executeFile(
      file + `.sql`
    );
  }//for each file listed
}//executeFilesInOrder

/**
 * Execute a sql file
 * @pre file path includes the .sql extension
 * @param filePath - the path to the file
 */
async function executeFile(filePath:string){
  const client = await pool.connect();
  try {
    // await client.query(`BEGIN`);

    //Read and split sql file
    const rawSql = await readSQLFile(filePath); //read file
    const stmts = splitSQLStatements(rawSql); //split file
    console.log(stmts);
    const len = stmts.length
    for(let i = 0; i<len; i++){
      console.log(`Executing statement ${i + 1} / ${len}`);
      const statement:string = stmts[i]!; //forces string typing
      console.log(`Statement: `, statement);
      await client.query(statement); //actually execute the statement
    }

  } catch (err){
    console.error("Error while executing SQL file: ", err instanceof Error ? err.message : String(err));
    throw err;
  }
  /**
   * A helper function designed to split input sql into multiple statements
   * @param sql - the raw sql statements
   * @returns {string[]} an array of statements to be executed
   */
  function splitSQLStatements(sql:string){
    return sql
      .split(`;`) //split statements by semicolons
      .map(stmt => stmt.trim()) //remove whitespace
      .filter(stmt => stmt.length > 0); //remove empty lines
  }//splitSQLStatements

  /**
   * A helper function to read a designated sql file.
   * @param filePath - the url to the file
   * @returns the sql content of a provided file
   */
  async function readSQLFile(filePath:string) {
    try{
      const fullPath = path.resolve(filePath);
      const sql = await promises.readFile(fullPath, `utf-8`);
      console.log("read: ", fullPath);
      return sql;
    } catch (err) {
      console.error("Error while reading SQL file: ", err instanceof Error ? err.message : String(err));
      throw err;
    }
  }//readSQLFile
}//executeFile

export default executeSQLFilesInOrder;
export {executeFile};
